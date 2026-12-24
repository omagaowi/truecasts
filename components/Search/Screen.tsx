import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  fetchPopularMovies,
  fetchPopularTV,
  searchMedia,
  PopularItem,
} from "~/lib/api";
import { useSearchStore } from "~/lib/searchStore";
import { SkeletonCardRow } from "~/components/SkeletonCard";
import ErrorState from "~/components/ErrorState";

type MediaItem = {
  id: string;
  title: string;
  image: ImageSourcePropType;
  type: "movie" | "tv";
  year?: string;
};

const recentlyOpened: MediaItem[] = [
  {
    id: "r1",
    title: "Interstellar",
    image: require("../../assets/images/movie3.jpg"),
    type: "movie",
    year: "2014",
  },
  {
    id: "r2",
    title: "Breaking Bad",
    image: require("../../assets/images/movie4.jpg"),
    type: "tv",
    year: "2008",
  },
  {
    id: "r3",
    title: "Dune",
    image: require("../../assets/images/movie7.jpg"),
    type: "movie",
    year: "2021",
  },
  {
    id: "r4",
    title: "The Avengers",
    image: require("../../assets/images/movie5.jpg"),
    type: "movie",
    year: "2012",
  },
];

const SectionHeader = ({
  title,
  showViewMore = false,
  onViewMore,
}: {
  title: string;
  showViewMore?: boolean;
  onViewMore?: () => void;
}) => (
  <View className="flex-row justify-between items-center mb-4 px-1">
    <Text
      className="text-xl text-primaryT"
      style={{ fontFamily: "Poppins_700Bold" }}
    >
      {title}
    </Text>
    {showViewMore && (
      <TouchableOpacity onPress={onViewMore}>
        <Text
          className="text-sm text-[#888]"
          style={{ fontFamily: "Poppins_400Regular" }}
        >
          View More
        </Text>
      </TouchableOpacity>
    )}
  </View>
);

const RecentCard = ({ item }: { item: MediaItem }) => {
  const router = useRouter();
  const cardWidth = 120;
  const cardHeight = cardWidth * 1.5;

  return (
    <TouchableOpacity
      className="mr-3"
      style={{ width: cardWidth }}
      onPress={() =>
        router.navigate({
          pathname: item.type === "movie" ? "/movie/[id]" : "/series/[id]",
          params: { id: item.id },
        })
      }
      activeOpacity={0.8}
    >
      <Image
        source={item.image}
        className="w-full rounded-lg"
        style={{ height: cardHeight }}
        resizeMode="cover"
      />
      <Text
        className="mt-2 text-primaryT text-sm"
        numberOfLines={1}
        style={{ fontFamily: "Poppins_400Regular" }}
        ellipsizeMode="tail"
      >
        {item.title}
      </Text>
    </TouchableOpacity>
  );
};

const MediaCard = ({ item }: { item: PopularItem }) => {
  const router = useRouter();
  const { width } = Dimensions.get("window");
  const cardWidth = (width - 48) / 2;
  const cardHeight = cardWidth * 1.5;

  const handlePress = () => {
    if (item.type === "movie") {
      router.navigate({
        pathname: "/movie/[id]",
        params: { id: item.id },
      });
    } else {
      router.navigate({
        pathname: "/series/[id]",
        params: { id: item.id },
      });
    }
  };

  return (
    <TouchableOpacity
      style={{ width: cardWidth, marginBottom: 24, marginHorizontal: 6 }}
      onPress={handlePress}
      activeOpacity={0.8}
    >
      {item.poster ? (
        <Image
          source={{ uri: item.poster }}
          style={{ width: cardWidth, height: cardHeight, borderRadius: 8 }}
          resizeMode="cover"
        />
      ) : (
        <View
          style={{
            width: cardWidth,
            height: cardHeight,
            borderRadius: 8,
            backgroundColor: "#333",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text className="text-[#666] text-xs">No Image</Text>
        </View>
      )}
      <Text
        className="mt-2 text-primaryT text-base"
        numberOfLines={1}
        style={{ fontFamily: "Poppins_700Bold" }}
        ellipsizeMode="tail"
      >
        {item.title}
      </Text>
      <Text
        className="text-[#666] text-xs"
        style={{ fontFamily: "Poppins_400Regular" }}
      >
        {item.year} • {item.type === "tv" ? "TV Series" : "Movie"}
      </Text>
    </TouchableOpacity>
  );
};

const Search = () => {
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const { query: searchQuery } = useSearchStore();

  // Search state
  const [searchResults, setSearchResults] = useState<PopularItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(true);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);

  // Popular state
  const [popularItems, setPopularItems] = useState<PopularItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moviePage, setMoviePage] = useState(1);
  const [tvPage, setTvPage] = useState(1);
  const [hasMoreMovies, setHasMoreMovies] = useState(true);
  const [hasMoreTV, setHasMoreTV] = useState(true);

  const isSearching = searchQuery.trim().length > 0;

  useEffect(() => {
    loadPopular();
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!searchQuery.trim()) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }

    debounceRef.current = setTimeout(() => {
      performSearch(searchQuery.trim(), 1);
    }, 400);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [searchQuery]);

  const performSearch = async (query: string, page: number) => {
    if (page === 1) {
      setSearchLoading(true);
      setSearchError(null);
      setSearchResults([]);
    } else {
      setSearchLoadingMore(true);
    }

    try {
      const res = await searchMedia(query, page);
      setSearchHasMore(res.page < res.total_pages);
      setSearchPage(res.page);

      if (page === 1) {
        setSearchResults(res.results);
      } else {
        setSearchResults((prev) => [...prev, ...res.results]);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearchLoading(false);
      setSearchLoadingMore(false);
    }
  };

  const loadMoreSearch = () => {
    if (searchLoadingMore || !searchHasMore || !searchQuery.trim()) return;
    performSearch(searchQuery.trim(), searchPage + 1);
  };

  const loadPopular = async () => {
    setLoading(true);
    setError(null);
    setMoviePage(1);
    setTvPage(1);

    try {
      const [moviesRes, tvRes] = await Promise.all([
        fetchPopularMovies(1),
        fetchPopularTV(1),
      ]);

      setHasMoreMovies(moviesRes.page < moviesRes.total_pages);
      setHasMoreTV(tvRes.page < tvRes.total_pages);

      const combined = interleaveResults(moviesRes.results, tvRes.results);
      setPopularItems(combined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  const loadMorePopular = async () => {
    if (loadingMore || (!hasMoreMovies && !hasMoreTV)) return;

    setLoadingMore(true);

    try {
      const nextMoviePage = hasMoreMovies ? moviePage + 1 : moviePage;
      const nextTvPage = hasMoreTV ? tvPage + 1 : tvPage;

      const promises: Promise<any>[] = [];
      if (hasMoreMovies) promises.push(fetchPopularMovies(nextMoviePage));
      if (hasMoreTV) promises.push(fetchPopularTV(nextTvPage));

      const results = await Promise.all(promises);

      let movieResults: PopularItem[] = [];
      let tvResults: PopularItem[] = [];

      if (hasMoreMovies && hasMoreTV) {
        const [moviesRes, tvRes] = results;
        movieResults = moviesRes.results;
        tvResults = tvRes.results;
        setHasMoreMovies(moviesRes.page < moviesRes.total_pages);
        setHasMoreTV(tvRes.page < tvRes.total_pages);
        setMoviePage(nextMoviePage);
        setTvPage(nextTvPage);
      } else if (hasMoreMovies) {
        const [moviesRes] = results;
        movieResults = moviesRes.results;
        setHasMoreMovies(moviesRes.page < moviesRes.total_pages);
        setMoviePage(nextMoviePage);
      } else if (hasMoreTV) {
        const [tvRes] = results;
        tvResults = tvRes.results;
        setHasMoreTV(tvRes.page < tvRes.total_pages);
        setTvPage(nextTvPage);
      }

      const combined = interleaveResults(movieResults, tvResults);
      setPopularItems((prev) => [...prev, ...combined]);
    } catch (err) {
      console.error("Failed to load more:", err);
    } finally {
      setLoadingMore(false);
    }
  };

  const interleaveResults = (movies: PopularItem[], tv: PopularItem[]) => {
    const combined: PopularItem[] = [];
    const maxLen = Math.max(movies.length, tv.length);
    for (let i = 0; i < maxLen; i++) {
      if (movies[i]) combined.push(movies[i]);
      if (tv[i]) combined.push(tv[i]);
    }
    return combined;
  };

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } =
        event.nativeEvent;
      const paddingToBottom = 200;
      const isCloseToBottom =
        layoutMeasurement.height + contentOffset.y >=
        contentSize.height - paddingToBottom;

      if (isCloseToBottom) {
        if (isSearching) {
          loadMoreSearch();
        } else {
          loadMorePopular();
        }
      }
    },
    [
      isSearching,
      searchLoadingMore,
      searchHasMore,
      searchPage,
      searchQuery,
      loadingMore,
      hasMoreMovies,
      hasMoreTV,
      moviePage,
      tvPage,
    ]
  );

  const hasMore = isSearching ? searchHasMore : hasMoreMovies || hasMoreTV;

  return (
    <ScrollView
      className="flex-1 w-full"
      contentContainerStyle={{ paddingBottom: 100, paddingHorizontal: 12 }}
      showsVerticalScrollIndicator={false}
      onScroll={handleScroll}
      scrollEventThrottle={400}
      keyboardShouldPersistTaps="handled"
    >
      {isSearching ? (
        /* Search Results View */
        <View className="mt-4">
          <SectionHeader title={`Search results for '${searchQuery}'`} />

          {searchLoading ? (
            <SkeletonCardRow count={6} />
          ) : searchError ? (
            <ErrorState
              message={searchError}
              onRetry={() => performSearch(searchQuery.trim(), 1)}
            />
          ) : searchResults.length === 0 ? (
            <View className="flex-1 items-center justify-center py-16">
              <Ionicons name="search-outline" size={48} color="#444" />
              <Text
                className="text-[#666] mt-4 text-center"
                style={{ fontFamily: "Poppins_400Regular" }}
              >
                No results found for '{searchQuery}'
              </Text>
            </View>
          ) : (
            <>
              <View className="flex-row flex-wrap justify-center">
                {searchResults.map((item) => (
                  <MediaCard key={`${item.type}-${item.id}`} item={item} />
                ))}
              </View>

              {searchLoadingMore && (
                <View className="py-6 items-center">
                  <ActivityIndicator size="small" color="#888" />
                </View>
              )}

              {!searchHasMore && searchResults.length > 0 && (
                <View className="py-6 items-center">
                  <Text
                    className="text-[#666] text-sm"
                    style={{ fontFamily: "Poppins_400Regular" }}
                  >
                    End of results
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
      ) : (
        /* Default View */
        <>
          {/* Recently Opened Section */}
          <View className="mt-4 mb-6">
            <SectionHeader title="Recently Opened" showViewMore />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingRight: 12 }}
            >
              {recentlyOpened.map((item) => (
                <RecentCard key={item.id} item={item} />
              ))}
            </ScrollView>
          </View>

          {/* Popular Section */}
          <View>
            <SectionHeader title="Popular" />

            {loading ? (
              <SkeletonCardRow count={6} />
            ) : error ? (
              <ErrorState message={error} onRetry={loadPopular} />
            ) : (
              <>
                <View className="flex-row flex-wrap justify-center">
                  {popularItems.map((item) => (
                    <MediaCard key={`${item.type}-${item.id}`} item={item} />
                  ))}
                </View>

                {loadingMore && (
                  <View className="py-6 items-center">
                    <ActivityIndicator size="small" color="#888" />
                  </View>
                )}

                {!hasMore && popularItems.length > 0 && (
                  <View className="py-6 items-center">
                    <Text
                      className="text-[#666] text-sm"
                      style={{ fontFamily: "Poppins_400Regular" }}
                    >
                      You've seen it all!
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
};

export default Search;
