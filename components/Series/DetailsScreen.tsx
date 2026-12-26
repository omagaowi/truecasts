import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  ScrollView,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Download } from "lucide-react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { Episode, fetchSeason, fetchTV, Season, TVDetails } from "~/lib/api";
import ErrorState from "~/components/ErrorState";
import { openQualitySheet } from "~/lib/qualitySheet";
import { requestPlay } from "~/lib/playback";
import WatchlistButton from "~/components/WatchlistButton";
import { useSeriesTarget } from "~/lib/playTarget";
import { useLibraryStore } from "~/lib/libraryStore";
import WatchProgressBar from "~/components/WatchProgressBar";
import { prefetchBestSource } from "~/lib/sources";
import { Block, DetailsSkeleton, usePulse } from "~/components/Movie/DetailsScreen";
import DetailsBar, { DownloadIndicator } from "~/components/Podcasts/DetailsBar";
import { DownloadItem, downloadStatusText, useDownloadsStore } from "~/lib/downloadsStore";
import { retryDownload } from "~/lib/downloadQueue";
import { isApiReachable } from "~/lib/connectivity";
import { downloadSeason } from "~/lib/downloadActions";

const { width, height } = Dimensions.get("window");
const POSTER_WIDTH = Math.min(width * 0.55, 220);
const STILL_WIDTH = 150;
const STILL_HEIGHT = (STILL_WIDTH * 9) / 16;

const EpisodesSkeleton = () => {
  const opacity = usePulse();
  return (
    <>
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} className="mb-7">
          <View className="flex-row items-center">
            <Block opacity={opacity} style={{ width: STILL_WIDTH, height: STILL_HEIGHT, borderRadius: 8 }} />
            <View className="flex-1 ml-4">
              <Block opacity={opacity} style={{ width: "80%", height: 16 }} />
              <Block opacity={opacity} style={{ width: 40, height: 12, marginTop: 8 }} />
            </View>
          </View>
          <Block opacity={opacity} style={{ width: "100%", height: 12, marginTop: 14 }} />
          <Block opacity={opacity} style={{ width: "70%", height: 12, marginTop: 6 }} />
        </View>
      ))}
    </>
  );
};

const EpisodeDownloadIcon = ({
  download,
  onPress,
}: {
  download?: DownloadItem;
  onPress: () => void;
}) => {
  return (
    <TouchableOpacity activeOpacity={0.7} className="p-2 ml-2 items-center" hitSlop={8} onPress={onPress}>
      {!download ? (
        <Download size={20} color="#E53935" />
      ) : download.status === "completed" ? (
        <Ionicons name="checkmark-circle" size={22} color="#E53935" />
      ) : download.status === "downloading" || download.status === "preparing" ? (
        <ActivityIndicator size="small" color="#E53935" />
      ) : download.status === "failed" ? (
        <Ionicons name="alert-circle-outline" size={22} color="#F44336" />
      ) : download.status === "paused" ? (
        <Ionicons name="pause-circle-outline" size={22} color="#E53935" />
      ) : (
        <Ionicons name="time-outline" size={22} color="#E53935" />
      )}
    </TouchableOpacity>
  );
};

// Builds enough of the series from saved download details to render the page offline
function offlineSeries(tmdbId: number, downloads: DownloadItem[]): TVDetails {
  const first = downloads[0];
  const seasonNumbers = [...new Set(downloads.map((d) => d.season!))].sort((a, b) => a - b);
  return {
    id: tmdbId,
    type: "tv",
    title: first.title,
    year: first.details?.year ?? "",
    overview: first.details?.overview ?? "",
    poster: first.poster,
    backdrop: null,
    rating: 0,
    seasons_count: seasonNumbers.length,
    episodes_count: downloads.length,
    genres: first.details?.genres ?? [],
    status: "",
    seasons: seasonNumbers.map((n) => ({
      season_number: n,
      name: `Season ${n}`,
      episode_count: downloads.filter((d) => d.season === n).length,
      air_date: null,
      poster: null,
    })),
    imdb_id: null,
  };
}

const toEpisode = (d: DownloadItem): Episode => ({
  episode_number: d.episode!,
  name: d.episode_title ?? `Episode ${d.episode}`,
  overview: d.details?.episode_overview ?? "",
  air_date: null,
  runtime: d.details?.runtime ?? null,
  still: d.details?.episode_still ?? null,
  rating: 0,
});

const SeriesDetails = () => {
  const { id, downloads } = useLocalSearchParams<{ id: string; downloads?: string }>();
  // Opened from Downloads: only show downloaded episodes until "View full season"
  const downloadsMode = downloads === "1";
  const [showFullSeason, setShowFullSeason] = useState(false);
  const [offline, setOffline] = useState(false);
  const [series, setSeries] = useState<TVDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<Season | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState<string | null>(null);
  const sheetRef = useRef<BottomSheetModal>(null);
  const target = useSeriesTarget(Number(id));
  const seriesHistory = useLibraryStore((s) => s.history);
  const allDownloads = useDownloadsStore((s) => s.items);
  const episodeDownloads = new Map<string, DownloadItem>(
    allDownloads
      .filter((d) => d.tmdb_id === Number(id) && d.season !== null)
      .map((d) => [`${d.season}:${d.episode}`, d])
  );
  const seriesDownloads = allDownloads.filter(
    (d) => d.tmdb_id === Number(id) && d.season !== null && d.episode !== null
  );
  const downloadedSeasons = new Set(seriesDownloads.map((d) => d.season));
  const episodeProgress = new Map(
    seriesHistory
      .filter((h) => h.tmdb_id === Number(id) && h.duration > 0)
      .map((h) => [`${h.season}:${h.episode}`, h.watch_timestamp / h.duration])
  );

  useEffect(() => {
    if (!target) return;
    // Search sources and fetch the best one's metadata in the background, so Play starts faster
    prefetchBestSource({
      type: "episode",
      tmdbId: Number(id),
      season: target.season,
      episode: target.episode,
    }).catch(() => {});
  }, [id, target?.season, target?.episode]);

  const load = async () => {
    setLoading(true);
    setError(null);
    const pickSeason = (data: TVDetails) =>
      (downloadsMode
        ? data.seasons.find((s) => downloadedSeasons.has(s.season_number))
        : undefined) ??
      data.seasons[0] ??
      null;
    try {
      // From Downloads, don't wait on a dead connection when the saved details can be shown
      if (downloadsMode && seriesDownloads.length > 0 && !(await isApiReachable())) {
        throw new Error("offline");
      }
      const data = await fetchTV(id);
      setSeries(data);
      setOffline(false);
      setSeason(pickSeason(data));
    } catch (err) {
      if (downloadsMode && seriesDownloads.length > 0) {
        const data = offlineSeries(Number(id), seriesDownloads);
        setSeries(data);
        setOffline(true);
        setSeason(pickSeason(data));
      } else {
        setError(err instanceof Error ? err.message : "Failed to load series");
      }
    } finally {
      setLoading(false);
    }
  };

  const loadEpisodes = async (seasonNumber: number) => {
    setEpisodesLoading(true);
    setEpisodesError(null);
    try {
      const data = await fetchSeason(id, seasonNumber);
      setEpisodes(data.episodes);
    } catch (err) {
      setEpisodesError(err instanceof Error ? err.message : "Failed to load episodes");
    } finally {
      setEpisodesLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const seasonDownloadKey = season
    ? seriesDownloads
        .filter((d) => d.season === season.season_number)
        .map((d) => d.episode)
        .join(",")
    : "";

  useEffect(() => {
    if (!season) return;
    if (downloadsMode && !showFullSeason) {
      setEpisodesError(null);
      setEpisodes(
        seriesDownloads
          .filter((d) => d.season === season.season_number)
          .map(toEpisode)
          .sort((a, b) => a.episode_number - b.episode_number)
      );
      return;
    }
    loadEpisodes(season.season_number);
  }, [season?.season_number, showFullSeason, downloadsMode, seasonDownloadKey]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    []
  );

  const selectSeason = (s: Season) => {
    setSeason(s);
    setShowFullSeason(false);
    sheetRef.current?.dismiss();
  };

  if (loading) return <DetailsSkeleton />;
  if (error || !series) {
    return (
      <View className="flex-1 w-full">
        <ErrorState message={error ?? "Series not found"} onRetry={load} />
      </View>
    );
  }

  const seasonDownloads = season
    ? episodes.map((ep) => episodeDownloads.get(`${season.season_number}:${ep.episode_number}`))
    : [];
  const seasonDownloadState: DownloadIndicator = seasonDownloads.some(
    (d) => d?.status === "downloading" || d?.status === "preparing"
  )
    ? "downloading"
    : seasonDownloads.some((d) => d?.status === "queued" || d?.status === "paused")
      ? "queued"
      : episodes.length > 0 && seasonDownloads.every((d) => d?.status === "completed")
        ? "done"
        : "none";

  const episodeDetails = (ep: Episode) => ({
    overview: series.overview,
    year: series.year,
    genres: series.genres,
    episode_overview: ep.overview,
    episode_still: ep.still,
    runtime: ep.runtime,
  });

  const handleSeasonDownload = () => {
    if (!season || episodes.length === 0) return;
    downloadSeason(
      { tmdb_id: series.id, type: "tv", title: series.title, poster: series.poster },
      season.season_number,
      episodes.map((ep) => ({
        episode: ep.episode_number,
        title: ep.name || null,
        details: episodeDetails(ep),
      }))
    );
  };

  const handleEpisodeDownload = (ep: Episode) => {
    if (!season) return;
    const existing = episodeDownloads.get(`${season.season_number}:${ep.episode_number}`);
    if (existing?.status === "failed") {
      retryDownload(existing.id);
      return;
    }
    if (existing) {
      ToastAndroid.show(
        existing.status === "completed" ? "Already downloaded" : "Already in downloads",
        ToastAndroid.SHORT
      );
      return;
    }
    openQualitySheet({
      title: series.title,
      type: "episode",
      tmdbId: series.id,
      poster: series.poster,
      season: season.season_number,
      episode: ep.episode_number,
      episodeTitle: ep.name,
      mode: "download",
      downloadDetails: episodeDetails(ep),
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          header: () => (
            <DetailsBar onDownload={handleSeasonDownload} downloadState={seasonDownloadState} />
          ),
        }}
      />
      <ScrollView
        className="w-full"
        contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center mt-4">
          {series.poster ? (
            <Image
              source={{ uri: series.poster }}
              style={{ width: POSTER_WIDTH, height: POSTER_WIDTH * 1.5, borderRadius: 8, backgroundColor: "#1d1d1d" }}
              resizeMode="cover"
            />
          ) : (
            <View
              style={{ width: POSTER_WIDTH, height: POSTER_WIDTH * 1.5, borderRadius: 8 }}
              className="bg-[#1d1d1d] items-center justify-center"
            >
              <Text className="text-[#666] text-xs">No Image</Text>
            </View>
          )}

          <Text
            className="text-primaryT text-2xl mt-6 text-center"
            style={{ fontFamily: "Poppins_700Bold" }}
            numberOfLines={2}
          >
            {series.title}
          </Text>
          <Text className="text-[#888] text-sm mt-1 text-center" style={{ fontFamily: "Poppins_400Regular" }}>
            {[series.year, series.genres.join(", ")].filter(Boolean).join(" • ")}
          </Text>

          <View className="flex-row mt-6">
            <TouchableOpacity
              activeOpacity={0.8}
              className={`bg-[#E53935] flex-row items-center justify-center rounded-md mx-[7px] min-w-[140px] px-5 h-[45px] ${target ? "" : "opacity-60"}`}
              disabled={!target}
              onPress={() => {
                if (!target) return;
                requestPlay({
                  title: series.title,
                  type: "episode",
                  tmdbId: series.id,
                  poster: series.poster,
                  season: target.season,
                  episode: target.episode,
                  episodeTitle: target.episodeTitle,
                  resumeFrom: target.resumeFrom,
                  resumeFraction: target.resumeFraction,
                }, { fromDownloads: downloadsMode });
              }}
            >
              <Ionicons name="play" size={20} color="#fff" />
              <Text className="text-white ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
                {target
                  ? `${target.resume ? "Continue" : "Play"} S${target.season}E${target.episode}`
                  : "Play"}
              </Text>
            </TouchableOpacity>
            <WatchlistButton
              item={{ tmdb_id: series.id, type: "tv", title: series.title, poster: series.poster }}
            />
          </View>
        </View>

        {!!series.overview && (
          <Text className="text-[#aaa] text-sm leading-6 mt-8" style={{ fontFamily: "Poppins_400Regular" }}>
            {series.overview}
          </Text>
        )}

        {season && (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => sheetRef.current?.present()}
          className="flex-row items-center justify-between self-center w-[238px] bg-[#1d1d1d] rounded-md px-4 h-[45px] mt-8 mb-5"
        >
          <Text className="text-primaryT" style={{ fontFamily: "Poppins_700Bold" }}>
            {season.name}
          </Text>
          <Ionicons name="chevron-down" size={18} color="#E53935" />
        </TouchableOpacity>
        )}

        {episodesLoading ? (
          <EpisodesSkeleton />
        ) : episodesError ? (
          <View className="h-[250px]">
            <ErrorState message={episodesError} onRetry={() => season && loadEpisodes(season.season_number)} />
          </View>
        ) : (
        episodes.map((ep) => (
          <TouchableOpacity
            key={ep.episode_number}
            activeOpacity={0.8}
            className="mb-7"
            onPress={() =>
              season &&
              requestPlay({
                title: series.title,
                type: "episode",
                tmdbId: series.id,
                poster: series.poster,
                season: season.season_number,
                episode: ep.episode_number,
                episodeTitle: ep.name,
              }, { fromDownloads: downloadsMode })
            }
          >
            <View className="flex-row items-center">
              <View>
                {ep.still ? (
                  <Image
                    source={{ uri: ep.still }}
                    style={{ width: STILL_WIDTH, height: STILL_HEIGHT, borderRadius: 8, backgroundColor: "#1d1d1d" }}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={{ width: STILL_WIDTH, height: STILL_HEIGHT, borderRadius: 8 }} className="bg-[#1d1d1d]" />
                )}
                {season && episodeProgress.has(`${season.season_number}:${ep.episode_number}`) && (
                  <WatchProgressBar
                    fraction={episodeProgress.get(`${season.season_number}:${ep.episode_number}`)!}
                  />
                )}
                <View className="absolute inset-0 items-center justify-center">
                  <View className="w-[36px] h-[36px] rounded-full bg-black/60 items-center justify-center">
                    <Ionicons name="play" size={16} color="#fff" />
                  </View>
                </View>
              </View>
              <View className="flex-1 ml-4">
                <Text className="text-primaryT text-base" style={{ fontFamily: "Poppins_700Bold" }} numberOfLines={2}>
                  {ep.episode_number}. {ep.name}
                </Text>
                {!!ep.runtime && (
                  <Text className="text-[#666] text-xs mt-1" style={{ fontFamily: "Poppins_400Regular" }}>
                    {ep.runtime}m
                  </Text>
                )}
                {(() => {
                  const d = season
                    ? episodeDownloads.get(`${season.season_number}:${ep.episode_number}`)
                    : undefined;
                  return d ? (
                    <Text
                      className={`text-xs mt-1 ${d.status === "failed" ? "text-[#F44336]" : "text-[#E53935]"}`}
                      style={{ fontFamily: "Poppins_400Regular" }}
                      numberOfLines={1}
                    >
                      {downloadStatusText(d)}
                    </Text>
                  ) : null;
                })()}
              </View>
              <EpisodeDownloadIcon
                download={season ? episodeDownloads.get(`${season.season_number}:${ep.episode_number}`) : undefined}
                onPress={() => handleEpisodeDownload(ep)}
              />
            </View>
            {!!ep.overview && (
              <Text className="text-[#aaa] text-sm leading-5 mt-3" style={{ fontFamily: "Poppins_400Regular" }} numberOfLines={3}>
                {ep.overview}
              </Text>
            )}
          </TouchableOpacity>
        ))
        )}

        {downloadsMode && season && !offline && !episodesLoading && (
          <TouchableOpacity
            onPress={() => setShowFullSeason((v) => !v)}
            activeOpacity={0.7}
            className="self-center py-2 px-4"
            hitSlop={8}
          >
            <Text className="text-[#E53935] text-sm" style={{ fontFamily: "Poppins_700Bold" }}>
              {showFullSeason ? "Show downloaded only" : "View full season"}
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <BottomSheetModal
        ref={sheetRef}
        maxDynamicContentSize={height * 0.7}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: "#111" }}
        handleIndicatorStyle={{ backgroundColor: "#444" }}
      >
        <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 30 }}>
          <Text className="text-primaryT text-lg px-5 mb-2" style={{ fontFamily: "Poppins_700Bold" }}>
            Select Season
          </Text>
          {(downloadsMode
            ? series.seasons.filter((s) => downloadedSeasons.has(s.season_number))
            : series.seasons
          ).map((s) => {
            const selected = s.season_number === season?.season_number;
            return (
              <TouchableOpacity
                key={s.season_number}
                activeOpacity={0.7}
                onPress={() => selectSeason(s)}
                className="flex-row items-center justify-between px-5 py-4"
              >
                <View>
                  <Text
                    className={selected ? "text-[#E53935]" : "text-primaryT"}
                    style={{ fontFamily: selected ? "Poppins_700Bold" : "Poppins_400Regular" }}
                  >
                    {s.name}
                  </Text>
                  <Text className="text-[#666] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
                    {s.episode_count} episodes
                  </Text>
                </View>
                {selected && <Ionicons name="checkmark" size={20} color="#E53935" />}
              </TouchableOpacity>
            );
          })}
        </BottomSheetScrollView>
      </BottomSheetModal>
    </>
  );
};

export default SeriesDetails;
