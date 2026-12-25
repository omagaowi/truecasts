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
import { addTorrent, fetchMovieTorrents, fetchTVTorrents, TorrentResult } from "~/lib/api";
import { startStreamFromQuality } from "./StreamManager";
import { torrentCacheKey, useTorrentCache } from "~/lib/torrentCache";

const { height } = Dimensions.get("window");

const MIN_SEEDERS = 5;
const MAX_SIZE_GB = 10;

function sizeInGB(size: string): number | null {
  const m = size.match(/([\d.]+)\s*(GB|MB)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2].toUpperCase() === "GB" ? n : n / 1024;
}

function rankOptions(options: TorrentOption[]): TorrentOption[] {
  return options
    .filter((o) => o.seeders >= MIN_SEEDERS)
    .filter((o) => {
      const gb = sizeInGB(o.size);
      return gb === null || gb <= MAX_SIZE_GB;
    })
    .sort((a, b) => b.seeders - a.seeders);
}

// Phones often can't decode these video codecs or surround audio formats
const RISKY_FORMAT = /x265|hevc|h\.?265|10.?bit|\bav1\b|\bddp?\s?5\.1|e?ac-?3|\bdts|atmos|\.mkv\b/i;

function mayNotPlay(option: TorrentOption): boolean {
  return RISKY_FORMAT.test(`${option.title} ${option.quality}`);
}

function mapTorrentToOption(torrent: TorrentResult, index: number): TorrentOption {
  const hash = torrent.magnet.match(/btih:([a-fA-F0-9]{40})/i)?.[1] || `${index}`;
  return {
    id: hash,
    title: torrent.title,
    quality: torrent.quality,
    source: torrent.source,
    size: torrent.size,
    seeders: torrent.seeds,
    magnet: torrent.magnet,
  };
}

const QualityOption = ({
  option,
  onPress,
}: {
  option: TorrentOption;
  onPress: () => void;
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
          {mayNotPlay(option) && (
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
        </View>
      </View>
      <View className="bg-[#E53935] rounded-full w-9 h-9 items-center justify-center">
        <Ionicons name="play" size={16} color="#fff" />
      </View>
    </TouchableOpacity>
  );
};

const QualitySheet = () => {
  const [params, setParams] = useState<QualitySheetParams | null>(null);
  const [torrents, setTorrents] = useState<TorrentOption[]>([]);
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

    try {
      const cache = useTorrentCache.getState();
      const key = torrentCacheKey(p.tmdbId, p.season, p.episode);
      let results: TorrentResult[] = cache.get(key) ?? [];

      if (results.length === 0) {
        if (p.type === "movie") {
          const response = await fetchMovieTorrents(p.tmdbId);
          results = response.torrents;
        } else if (p.type === "episode" && p.season && p.episode) {
          const response = await fetchTVTorrents(p.tmdbId, p.season, p.episode);
          results = response.torrents;
        }
        if (results.length > 0) cache.set(key, results);
      }

      const options = results.map(mapTorrentToOption);
      const ranked = rankOptions(options);
      setTorrents(ranked);

      // Warm up metadata for the best source that should play, so tapping it starts faster
      const likelyPick = ranked.find((o) => !mayNotPlay(o));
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

  const handleSelect = (option: TorrentOption) => {
    closeQualitySheet();
    if (params) {
      const displayTitle =
        params.type === "episode"
          ? `${params.title} S${params.season}E${params.episode}`
          : params.title;
      const target =
        params.type === "episode" && params.season && params.episode
          ? { season: params.season, episode: params.episode }
          : undefined;
      startStreamFromQuality(option, displayTitle, target);
    }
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
          Select Quality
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
          torrents.map((option) => (
            <QualityOption
              key={option.id}
              option={option}
              onPress={() => handleSelect(option)}
            />
          ))
        )}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
};

export default QualitySheet;
