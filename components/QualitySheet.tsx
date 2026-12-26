import { useCallback, useState } from "react";
import { ActivityIndicator, Dimensions, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import {
  qualitySheetRef,
  getQualitySheetParams,
  closeQualitySheet,
  TorrentOption,
  QualitySheetParams,
} from "~/lib/qualitySheet";
import { addTorrent, getKnownAudio, TorrentResult } from "~/lib/api";
import { startStreamFromQuality } from "./StreamManager";
import {
  loadSources,
  mayNotPlay,
  isHeavy,
  rankEfficientSources,
  rankSources,
  resolutionFloor,
} from "~/lib/sources";
import { startDownload } from "~/lib/downloadActions";
import { checkSourceAudio, SourceAudio } from "~/lib/audioCheck";

// How many top efficient sources Auto-select checks for natively playable audio
const AUTO_CHECK_CANDIDATES = 3;

const InlineWarning = ({
  label,
  onConfirm,
  onCancel,
}: {
  label: string;
  onConfirm: () => void;
  onCancel: () => void;
}) => (
  <View className="mx-5 mb-3 p-3 rounded-md bg-[#1d1d1d]">
    <View className="flex-row items-center">
      <Ionicons name="volume-mute-outline" size={16} color="#E53935" />
      <Text className="text-primaryT text-sm ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
        No sound offline
      </Text>
    </View>
    <Text className="text-[#888] text-xs mt-1" style={{ fontFamily: "Poppins_400Regular" }}>
      This source's audio ({label}) won't play on this phone when downloaded. Streaming it still
      works.
    </Text>
    <View className="flex-row mt-3">
      <TouchableOpacity
        onPress={onConfirm}
        activeOpacity={0.8}
        className="bg-[#E53935] rounded-md px-4 py-2 mr-2"
      >
        <Text className="text-white text-xs" style={{ fontFamily: "Poppins_700Bold" }}>
          Download anyway
        </Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onCancel} activeOpacity={0.8} className="rounded-md px-4 py-2">
        <Text className="text-[#aaa] text-xs" style={{ fontFamily: "Poppins_700Bold" }}>
          Cancel
        </Text>
      </TouchableOpacity>
    </View>
  </View>
);

const { height } = Dimensions.get("window");

const QualityOption = ({
  option,
  onPress,
  download = false,
  audio,
  checking = false,
  heavy = false,
}: {
  option: TorrentOption;
  onPress: () => void;
  download?: boolean;
  audio?: SourceAudio;
  checking?: boolean;
  heavy?: boolean;
}) => {
  const isHighSeeds = option.seeders >= 100;
  const isMediumSeeds = option.seeders >= 30 && option.seeders < 100;

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      className="flex-row items-center justify-between px-5 py-4 border-b border-[#222]"
    >
      <View className="flex-1 mr-3">
        <View className="flex-row items-center flex-wrap">
          <Text
            className="text-primaryT text-base"
            style={{ fontFamily: "Poppins_700Bold" }}
          >
            {option.quality}
          </Text>
          <Text
            className="text-[#888] text-sm ml-2"
            style={{ fontFamily: "Poppins_400Regular" }}
          >
            {option.source}
          </Text>
        </View>
        <View className="flex-row items-center mt-1">
          <Text
            className="text-[#666] text-xs"
            style={{ fontFamily: "Poppins_400Regular" }}
          >
            {option.size}
          </Text>
          <View className="flex-row items-center ml-3">
            <Ionicons
              name="arrow-up"
              size={12}
              color={isHighSeeds ? "#4CAF50" : isMediumSeeds ? "#FFC107" : "#F44336"}
            />
            <Text
              className="text-xs ml-1"
              style={{
                fontFamily: "Poppins_400Regular",
                color: isHighSeeds ? "#4CAF50" : isMediumSeeds ? "#FFC107" : "#F44336",
              }}
            >
              {option.seeders}
            </Text>
          </View>
          {audio && !audio.supported && (
            <View className="flex-row items-center ml-3">
              <Ionicons
                name={download ? "volume-mute-outline" : "swap-horizontal"}
                size={12}
                color="#E53935"
              />
              <Text
                className="text-[#E53935] text-xs ml-1"
                style={{ fontFamily: "Poppins_400Regular" }}
                numberOfLines={1}
              >
                {download ? `No sound offline · ${audio.label}` : "Converted audio"}
              </Text>
            </View>
          )}
          {!audio && mayNotPlay(option) && (
            <View className="flex-row items-center ml-3">
              <Ionicons name="warning-outline" size={12} color="#888" />
              <Text
                className="text-[#888] text-xs ml-1"
                style={{ fontFamily: "Poppins_400Regular" }}
              >
                May not play
              </Text>
            </View>
          )}
          {heavy && !download && (
            <View className="flex-row items-center ml-3">
              <Ionicons name="barbell-outline" size={12} color="#FFC107" />
              <Text
                className="text-[#FFC107] text-xs ml-1"
                style={{ fontFamily: "Poppins_400Regular" }}
              >
                Heavy � may buffer
              </Text>
            </View>
          )}
        </View>
      </View>
      <View className="bg-[#E53935] rounded-full w-9 h-9 items-center justify-center">
        {checking ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Ionicons name={download ? "download-outline" : "play"} size={16} color="#fff" />
        )}
      </View>
    </TouchableOpacity>
  );
};

const QualitySheet = () => {
  const [params, setParams] = useState<QualitySheetParams | null>(null);
  const [torrents, setTorrents] = useState<TorrentOption[]>([]);
  const [rawTorrents, setRawTorrents] = useState<TorrentResult[]>([]);
  // Audio results the server already knows, keyed by lowercase info hash
  const [knownAudio, setKnownAudio] = useState<Record<string, SourceAudio>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [warning, setWarning] = useState<{ id: string; option: TorrentOption; label: string } | null>(
    null
  );
  const [autoPicking, setAutoPicking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    []
  );

  const fetchTorrents = async (p: QualitySheetParams) => {
    setLoading(true);
    setError(null);
    setTorrents([]);
    setWarning(null);
    setCheckingId(null);
    setAutoPicking(false);

    getKnownAudio()
      .then((known) => {
        const mapped: Record<string, SourceAudio> = {};
        for (const [hash, info] of Object.entries(known)) {
          mapped[hash.toLowerCase()] = {
            supported: info.supported,
            label: info.labels.join(", ") || "this audio format",
          };
        }
        setKnownAudio(mapped);
      })
      .catch(() => {});

    try {
      const raw = await loadSources(p);
      setRawTorrents(raw);
      const ranked = rankSources(raw);
      setTorrents(ranked);

      // Warm up metadata for the best source that should play, so tapping it starts faster
      const likelyPick = p.mode === "download" ? null : ranked.find((o) => !mayNotPlay(o));
      if (likelyPick) addTorrent(likelyPick.magnet).catch(() => {});
    } catch (err) {
      console.error("[QualitySheet] Error fetching torrents:", err);
      setError(err instanceof Error ? err.message : "Failed to find sources");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = useCallback((index: number) => {
    if (index === 0) {
      const currentParams = getQualitySheetParams();
      setParams(currentParams);
      if (currentParams) {
        fetchTorrents(currentParams);
      }
    }
  }, []);

  const isDownload = params?.mode === "download";
  const audioFor = (option: TorrentOption): SourceAudio | undefined =>
    knownAudio[option.id.toLowerCase()];
  const rememberAudio = (option: TorrentOption, audio: SourceAudio | null) => {
    if (audio) setKnownAudio((k) => ({ ...k, [option.id.toLowerCase()]: audio }));
  };

  const queueDownload = (option: TorrentOption) => {
    if (!params) return;
    closeQualitySheet();
    startDownload({
      tmdb_id: params.tmdbId,
      type: params.type === "episode" ? "tv" : "movie",
      title: params.title,
      poster: params.poster,
      season: params.season ?? null,
      episode: params.episode ?? null,
      episode_title: params.episodeTitle ?? null,
      details: params.downloadDetails ?? null,
      magnet: option.magnet,
    });
  };

  const startPlayback = (option: TorrentOption) => {
    if (!params) return;
    closeQualitySheet();
    const displayTitle =
      params.type === "episode" ? `${params.title} S${params.season}E${params.episode}` : params.title;
    const target =
      params.type === "episode" && params.season && params.episode
        ? { season: params.season, episode: params.episode }
        : undefined;
    startStreamFromQuality(option, displayTitle, target, {
      tmdb_id: params.tmdbId,
      title: params.title,
      poster: params.poster,
      season: params.season ?? null,
      episode: params.episode ?? null,
      resumeFrom: params.resumeFrom,
      resumeFraction: params.resumeFraction,
      episodeTitle: params.episodeTitle,
    });
  };

  // Streaming converts unsupported audio on the server, so only downloads need the check
  const handleSelect = async (option: TorrentOption) => {
    if (!params) return;
    if (!isDownload) return startPlayback(option);

    setWarning(null);
    let audio: SourceAudio | null = audioFor(option) ?? null;
    if (!audio) {
      setCheckingId(option.id);
      audio = await checkSourceAudio(option.magnet, params.season ?? null, params.episode ?? null);
      setCheckingId(null);
      rememberAudio(option, audio);
    }
    if (audio && !audio.supported) {
      setWarning({ id: option.id, option, label: audio.label });
      return;
    }
    queueDownload(option);
  };

  // Efficiency rule, preferring sources whose audio plays natively on the phone
  const handleAutoSelect = async () => {
    if (!params || autoPicking) return;
    const ranked = rankEfficientSources(rawTorrents, resolutionFloor(null), params.type);
    if (ranked.length === 0) return;
    setWarning(null);
    setAutoPicking(true);

    let chosen: TorrentOption | null = null;
    for (const option of ranked.slice(0, AUTO_CHECK_CANDIDATES)) {
      let audio: SourceAudio | null = audioFor(option) ?? null;
      if (!audio) {
        audio = await checkSourceAudio(option.magnet, params.season ?? null, params.episode ?? null);
        rememberAudio(option, audio);
      }
      if (!audio || audio.supported) {
        chosen = option;
        break;
      }
    }
    setAutoPicking(false);

    if (chosen) return isDownload ? queueDownload(chosen) : startPlayback(chosen);
    // Nothing plays natively: streaming falls back to converted audio, downloads ask first
    const fallback = ranked[0];
    if (!isDownload) return startPlayback(fallback);
    setWarning({ id: "auto", option: fallback, label: audioFor(fallback)?.label ?? "this audio format" });
  };

  const handleRetry = () => {
    if (params) {
      fetchTorrents(params);
    }
  };

  return (
    <BottomSheetModal
      ref={qualitySheetRef}
      maxDynamicContentSize={height * 0.6}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: "#111" }}
      handleIndicatorStyle={{ backgroundColor: "#444" }}
      onChange={handleChange}
    >
      <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Text
          className="text-primaryT text-lg px-5 mb-1"
          style={{ fontFamily: "Poppins_700Bold" }}
        >
          {params?.mode === "download" ? "Download" : "Select Quality"}
        </Text>
        {params && (
          <Text
            className="text-[#666] text-sm px-5 mb-4"
            style={{ fontFamily: "Poppins_400Regular" }}
          >
            {params.title}
            {params.type === "episode" &&
              ` • S${params.season}E${params.episode}`}
          </Text>
        )}

        {loading ? (
          <View className="py-12 items-center">
            <ActivityIndicator size="large" color="#E53935" />
            <Text
              className="text-[#888] mt-4"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              Finding sources...
            </Text>
          </View>
        ) : error ? (
          <View className="py-8 items-center px-5">
            <Ionicons name="alert-circle-outline" size={40} color="#F44336" />
            <Text
              className="text-[#888] mt-2 text-center"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              {error}
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleRetry}
              className="bg-[#E53935] rounded-md px-6 py-3 mt-4"
            >
              <Text
                className="text-white"
                style={{ fontFamily: "Poppins_700Bold" }}
              >
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : torrents.length === 0 ? (
          <View className="py-8 items-center">
            <Ionicons name="cloud-offline-outline" size={40} color="#666" />
            <Text
              className="text-[#666] mt-2"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              No sources found
            </Text>
          </View>
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleAutoSelect}
              disabled={autoPicking}
              className="flex-row items-center justify-between mx-5 mb-2 px-4 py-3 rounded-md bg-[#1d1d1d]"
            >
              <View className="flex-1 mr-3">
                <Text className="text-primaryT text-base" style={{ fontFamily: "Poppins_700Bold" }}>
                  Auto-select best source
                </Text>
                <Text className="text-[#888] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
                  {autoPicking
                    ? "Finding the best source…"
                    : "Efficient size with audio that plays on this phone"}
                </Text>
              </View>
              <View className="bg-[#E53935] rounded-full w-9 h-9 items-center justify-center">
                {autoPicking ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="flash" size={16} color="#fff" />
                )}
              </View>
            </TouchableOpacity>
            {warning?.id === "auto" && (
              <InlineWarning
                label={warning.label}
                onConfirm={() => queueDownload(warning.option)}
                onCancel={() => setWarning(null)}
              />
            )}
            {torrents.map((option) => (
              <View key={option.id}>
                <QualityOption
                  option={option}
                  onPress={() => handleSelect(option)}
                  download={isDownload}
                  audio={audioFor(option)}
                  checking={checkingId === option.id}
                  heavy={!!params && isHeavy(option, params.type)}
                />
                {warning?.id === option.id && (
                  <InlineWarning
                    label={warning.label}
                    onConfirm={() => queueDownload(option)}
                    onCancel={() => setWarning(null)}
                  />
                )}
              </View>
            ))}
          </>
        )}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
};

export default QualitySheet;
