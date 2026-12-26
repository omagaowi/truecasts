import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  CastMember,
  fetchMovie,
  fetchMovieCast,
  MovieDetails as Movie,
} from "~/lib/api";
import ErrorState from "~/components/ErrorState";
import { openQualitySheet } from "~/lib/qualitySheet";
import { requestPlay } from "~/lib/playback";
import { prefetchBestSource } from "~/lib/sources";
import WatchlistButton from "~/components/WatchlistButton";
import { useMovieResume } from "~/lib/playTarget";
import { useProgress } from "~/lib/libraryStore";
import WatchProgressBar from "~/components/WatchProgressBar";
import DetailsBar, { DownloadIndicator } from "~/components/Podcasts/DetailsBar";
import { downloadId, downloadStatusText, useDownload } from "~/lib/downloadsStore";
import { retryDownload } from "~/lib/downloadQueue";
import { isApiReachable } from "~/lib/connectivity";

const { width } = Dimensions.get("window");
const POSTER_WIDTH = Math.min(width * 0.55, 220);
const TRAILER_WIDTH = 220;

const initials = (name: string) =>
  name.split(" ").map((p) => p[0]).slice(0, 2).join("");

const SectionTitle = ({ title }: { title: string }) => (
  <Text
    className="text-primaryT text-xl mt-8 mb-4"
    style={{ fontFamily: "Poppins_700Bold" }}
  >
    {title}
  </Text>
);

export const usePulse = () => {
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 800, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);
  return opacity;
};

export const Block = ({ style, opacity }: { style: object; opacity: Animated.Value }) => (
  <Animated.View style={[{ backgroundColor: "#333", borderRadius: 6, opacity }, style]} />
);

export const DetailsSkeleton = () => {
  const opacity = usePulse();
  return (
    <View className="items-center mt-4 px-5">
      <Block opacity={opacity} style={{ width: POSTER_WIDTH, height: POSTER_WIDTH * 1.5, borderRadius: 8 }} />
      <Block opacity={opacity} style={{ width: 180, height: 24, marginTop: 24 }} />
      <Block opacity={opacity} style={{ width: 140, height: 14, marginTop: 10 }} />
      <View className="flex-row mt-6">
        <Block opacity={opacity} style={{ width: 140, height: 45, marginHorizontal: 7 }} />
        <Block opacity={opacity} style={{ width: 70, height: 45, marginHorizontal: 7 }} />
      </View>
      <Block opacity={opacity} style={{ width: "100%", height: 14, marginTop: 32 }} />
      <Block opacity={opacity} style={{ width: "100%", height: 14, marginTop: 8 }} />
      <Block opacity={opacity} style={{ width: "70%", height: 14, marginTop: 8, alignSelf: "flex-start" }} />
    </View>
  );
};

const CastSkeleton = () => {
  const opacity = usePulse();
  return (
    <View className="flex-row">
      {Array.from({ length: 5 }).map((_, i) => (
        <View key={i} className="items-center mr-4" style={{ width: 80 }}>
          <Block opacity={opacity} style={{ width: 64, height: 64, borderRadius: 32 }} />
          <Block opacity={opacity} style={{ width: 60, height: 10, marginTop: 8 }} />
          <Block opacity={opacity} style={{ width: 40, height: 10, marginTop: 6 }} />
        </View>
      ))}
    </View>
  );
};

const CastItem = ({ member }: { member: CastMember }) => (
  <View className="items-center mr-4" style={{ width: 80 }}>
    {member.profile ? (
      <Image
        source={{ uri: member.profile }}
        style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#1d1d1d" }}
      />
    ) : (
      <View className="w-[64px] h-[64px] rounded-full bg-[#1d1d1d] items-center justify-center">
        <Text className="text-[#888]" style={{ fontFamily: "Poppins_700Bold" }}>
          {initials(member.name)}
        </Text>
      </View>
    )}
    <Text
      className="text-primaryT text-xs mt-2 text-center"
      style={{ fontFamily: "Poppins_400Regular" }}
      numberOfLines={2}
    >
      {member.name}
    </Text>
    <Text
      className="text-[#666] text-xs text-center"
      style={{ fontFamily: "Poppins_400Regular" }}
      numberOfLines={1}
    >
      {member.character}
    </Text>
  </View>
);

const CastSection = ({ movieId }: { movieId: string }) => {
  const [cast, setCast] = useState<CastMember[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (nextPage: number) => {
    if (nextPage === 1) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const res = await fetchMovieCast(movieId, nextPage);
      setCast((prev) => (nextPage === 1 ? res.results : [...prev, ...res.results]));
      setPage(res.page);
      setHasMore(res.page < res.total_pages);
    } catch (err) {
      if (nextPage === 1) {
        setError(err instanceof Error ? err.message : "Failed to load cast");
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load(1);
  }, [movieId]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const nearEnd = layoutMeasurement.width + contentOffset.x >= contentSize.width - 200;
    if (nearEnd && hasMore && !loadingMore && !loading) {
      load(page + 1);
    }
  };

  if (!loading && !error && cast.length === 0) return null;

  return (
    <>
      <SectionTitle title="Cast" />
      {loading ? (
        <CastSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={() => load(1)} />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={400}
        >
          {cast.map((member) => (
            <CastItem key={`${member.id}-${member.character}`} member={member} />
          ))}
          {loadingMore && (
            <View className="justify-center" style={{ height: 64, width: 40 }}>
              <ActivityIndicator size="small" color="#888" />
            </View>
          )}
        </ScrollView>
      )}
    </>
  );
};

const MovieDetails = () => {
  const { id, downloads } = useLocalSearchParams<{ id: string; downloads?: string }>();
  const downloadsMode = downloads === "1";
  const [offline, setOffline] = useState(false);
  const resume = useMovieResume(Number(id));
  const progress = useProgress(Number(id), null, null);
  const download = useDownload(downloadId(Number(id), null, null));
  const downloadState: DownloadIndicator = !download
    ? "none"
    : download.status === "completed"
      ? "done"
      : download.status === "downloading" || download.status === "preparing"
        ? "downloading"
        : download.status === "failed"
          ? "none"
          : "queued";
  const [movie, setMovie] = useState<Movie | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (download?.status === "completed" && !(await isApiReachable())) {
        throw new Error("offline");
      }
      setMovie(await fetchMovie(id));
      setOffline(false);
    } catch (err) {
      // Downloaded movies still open offline, built from details saved at download time
      if (download?.status === "completed") {
        setMovie({
          id: download.tmdb_id,
          type: "movie",
          title: download.title,
          year: download.details?.year ?? "",
          overview: download.details?.overview ?? "",
          poster: download.poster,
          backdrop: null,
          rating: 0,
          runtime: download.details?.runtime ?? 0,
          genres: download.details?.genres ?? [],
          imdb_id: null,
          trailers: [],
        });
        setOffline(true);
      } else {
        setError(err instanceof Error ? err.message : "Failed to load movie");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // Search sources and fetch the best one's metadata in the background, so Play starts faster
    prefetchBestSource({ type: "movie", tmdbId: Number(id) }).catch(() => {});
  }, [id]);

  if (loading) return <DetailsSkeleton />;
  if (error || !movie) {
    return (
      <View className="flex-1 w-full">
        <ErrorState message={error ?? "Movie not found"} onRetry={load} />
      </View>
    );
  }

  const handleDownload = () => {
    if (download?.status === "failed") {
      retryDownload(download.id);
      return;
    }
    if (download) {
      ToastAndroid.show(
        download.status === "completed" ? "Already downloaded" : "Already in downloads",
        ToastAndroid.SHORT
      );
      return;
    }
    openQualitySheet({
      title: movie.title,
      type: "movie",
      tmdbId: movie.id,
      poster: movie.poster,
      mode: "download",
      downloadDetails: {
        overview: movie.overview,
        year: movie.year,
        genres: movie.genres,
        runtime: movie.runtime,
      },
    });
  };

  return (
    <>
    <Stack.Screen
      options={{
        header: () => <DetailsBar onDownload={handleDownload} downloadState={downloadState} />,
      }}
    />
    <ScrollView
      className="w-full"
      contentContainerStyle={{ paddingBottom: 120, paddingHorizontal: 20 }}
      showsVerticalScrollIndicator={false}
    >
      <View className="items-center mt-4">
        <View>
          {movie.poster ? (
            <Image
              source={{ uri: movie.poster }}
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
          {progress && progress.duration > 0 && (
            <WatchProgressBar fraction={progress.watch_timestamp / progress.duration} />
          )}
        </View>

        <Text
          className="text-primaryT text-2xl mt-6 text-center"
          style={{ fontFamily: "Poppins_700Bold" }}
          numberOfLines={2}
        >
          {movie.title}
        </Text>
        <Text
          className="text-[#888] text-sm mt-1 text-center"
          style={{ fontFamily: "Poppins_400Regular" }}
        >
          {[movie.year, movie.genres.join(", ")].filter(Boolean).join(" • ")}
        </Text>
        {download && (
          <Text
            className={`text-xs mt-1 text-center ${download.status === "failed" ? "text-[#F44336]" : "text-[#E53935]"}`}
            style={{ fontFamily: "Poppins_400Regular" }}
          >
            {downloadStatusText(download)}
          </Text>
        )}

        <View className="flex-row mt-6">
          <TouchableOpacity
            activeOpacity={0.8}
            className="bg-[#E53935] flex-row items-center justify-center rounded-md mx-[7px] min-w-[140px] px-5 h-[45px]"
            onPress={() =>
              requestPlay({
                title: movie.title,
                type: "movie",
                tmdbId: movie.id,
                poster: movie.poster,
                resumeFrom: resume?.resumeFrom,
                resumeFraction: resume?.resumeFraction,
              }, { fromDownloads: downloadsMode })
            }
          >
            <Ionicons name="play" size={20} color="#fff" />
            <Text className="text-white ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
              {resume ? "Continue Watching" : "Play"}
            </Text>
          </TouchableOpacity>
          <WatchlistButton
            item={{ tmdb_id: movie.id, type: "movie", title: movie.title, poster: movie.poster }}
          />
        </View>
      </View>

      {!!movie.overview && (
        <Text
          className="text-[#aaa] text-sm leading-6 mt-8"
          style={{ fontFamily: "Poppins_400Regular" }}
        >
          {movie.overview}
        </Text>
      )}

      {movie.trailers.length > 0 && (
        <>
          <SectionTitle title="Trailers" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {movie.trailers.map((trailer) => (
              <TouchableOpacity
                key={trailer.key}
                activeOpacity={0.8}
                className="mr-3"
                style={{ width: TRAILER_WIDTH }}
                onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${trailer.key}`)}
              >
                <View>
                  <Image
                    source={{ uri: `https://img.youtube.com/vi/${trailer.key}/hqdefault.jpg` }}
                    style={{
                      width: TRAILER_WIDTH,
                      height: (TRAILER_WIDTH * 9) / 16,
                      borderRadius: 8,
                      backgroundColor: "#1d1d1d",
                    }}
                    resizeMode="cover"
                  />
                  <View className="absolute inset-0 items-center justify-center">
                    <Ionicons name="logo-youtube" size={44} color="#FF0000" />
                  </View>
                </View>
                <Text
                  className="text-primaryT text-xs mt-2"
                  style={{ fontFamily: "Poppins_400Regular" }}
                  numberOfLines={1}
                >
                  {trailer.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}

      {!offline && <CastSection movieId={id} />}
    </ScrollView>
    </>
  );
};

export default MovieDetails;
