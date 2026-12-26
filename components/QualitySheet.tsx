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
  audioLooksUnsupported,
  isHeavy,
  rankEfficientSources,
  rankSources,
  resolutionFloor,
  videoNeedsVlc,
} from "~/lib/sources";
import { startDownload } from "~/lib/downloadActions";
import type { SourceAudio } from "~/lib/audioCheck";

const { height } = Dimensions.get("window");

const QualityOption = ({
  option,
  onPress,
  download = false,
  audio,
  heavy = false,
}: {
  option: TorrentOption;
  onPress: () => void;
  download?: boolean;
  audio?: SourceAudio;
  heavy?: boolean;
}) => {
  // Known from the server's audio probe, otherwise guessed from the release name
  const text = `${option.title} ${option.quality}`;
  const vlc =
    (audio ? !audio.supported : audioLooksUnsupported(text)) || videoNeedsVlc(text);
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
          {vlc && (
            <View className="flex-row items-center ml-3">
              <Ionicons name="play-circle-outline" size={12} color="#FF8800" />
              <Text
                className="text-[#FF8800] text-xs ml-1"
                style={{ fontFamily: "Poppins_400Regular" }}
                numberOfLines={1}
              >
                Plays in VLC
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
                Heavy · may buffer
              </Text>
            </View>
          )}
        </View>
      </View>
      <View className="bg-[#E53935] rounded-full w-9 h-9 items-center justify-center">
        <Ionicons name={download ? "download-outline" : "play"} size={16} color="#fff" />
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
      const likelyPick = p.mode === "download" ? null : ranked[0];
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

  // Any codec plays: the phone's player for what it supports, VLC for the rest
  const handleSelect = (option: TorrentOption) => {
    if (!params) return;
    if (isDownload) queueDownload(option);
    else startPlayback(option);
  };

  // Efficiency rule: green, light, lowest resolution at or above 720p, smallest file
  const handleAutoSelect = () => {
    if (!params) return;
    const chosen = rankEfficientSources(rawTorrents, resolutionFloor(null), params.type)[0];
    if (chosen) handleSelect(chosen);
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
              className="flex-row items-center justify-between mx-5 mb-2 px-4 py-3 rounded-md bg-[#1d1d1d]"
            >
              <View className="flex-1 mr-3">
                <Text className="text-primaryT text-base" style={{ fontFamily: "Poppins_700Bold" }}>
                  Auto-select best source
                </Text>
                <Text className="text-[#888] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
                  Efficient size, avoids heavy files
                </Text>
              </View>
              <View className="bg-[#E53935] rounded-full w-9 h-9 items-center justify-center">
                <Ionicons name="flash" size={16} color="#fff" />
              </View>
            </TouchableOpacity>
            {torrents.map((option) => (
              <View key={option.id}>
                <QualityOption
                  option={option}
                  onPress={() => handleSelect(option)}
                  download={isDownload}
                  audio={audioFor(option)}
                  heavy={!!params && isHeavy(option, params.type)}
                />
              </View>
            ))}
          </>
        )}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
};

export default QualitySheet;
