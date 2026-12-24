import {
  Dimensions,
  FlatList,
  Image,
  ImageSourcePropType,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";

type MediaItem = {
  id: string;
  title: string;
  image: ImageSourcePropType;
  type: "movie" | "tv";
  season?: number;
  episode?: number;
  progress?: number; // 0-100
};

const recentlyWatched: MediaItem[] = [
  {
    id: "1",
    title: "Breaking Bad",
    image: require("../../assets/images/movie4.jpg"),
    type: "tv",
    season: 2,
    episode: 5,
    progress: 65,
  },
  {
    id: "2",
    title: "Inception",
    image: require("../../assets/images/movie1.jpg"),
    type: "movie",
    progress: 45,
  },
  {
    id: "3",
    title: "Stranger Things",
    image: require("../../assets/images/movie6.jpg"),
    type: "tv",
    season: 4,
    episode: 1,
    progress: 20,
  },
  {
    id: "4",
    title: "The Dark Knight",
    image: require("../../assets/images/movie2.jpg"),
    type: "movie",
    progress: 80,
  },
  {
    id: "5",
    title: "Interstellar",
    image: require("../../assets/images/movie3.jpg"),
    type: "movie",
    progress: 30,
  },
];

const watchlist: MediaItem[] = [
  {
    id: "w1",
    title: "Dune",
    image: require("../../assets/images/movie7.jpg"),
    type: "movie",
  },
  {
    id: "w2",
    title: "The Avengers",
    image: require("../../assets/images/movie5.jpg"),
    type: "movie",
  },
  {
    id: "w3",
    title: "Interstellar",
    image: require("../../assets/images/movie3.jpg"),
    type: "movie",
  },
  {
    id: "w4",
    title: "The Dark Knight",
    image: require("../../assets/images/movie2.jpg"),
    type: "movie",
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

const RecentlyWatchedCard = ({ item }: { item: MediaItem }) => {
  const router = useRouter();
  const cardWidth = 120;
  const cardHeight = cardWidth * 1.5; // 2:3 aspect ratio (TMDB poster standard)

  return (
    <TouchableOpacity
      className="mr-3"
      style={{ width: cardWidth }}
      onPress={() => router.navigate("/podcast/123")}
      activeOpacity={0.8}
    >
      <View className="relative">
        <Image
          source={item.image}
          className="w-full rounded-lg"
          style={{ height: cardHeight }}
          resizeMode="cover"
        />
        {/* Episode badge for TV shows */}
        {item.type === "tv" && item.season && item.episode && (
          <View className="absolute top-2 right-2 bg-black/70 px-2 py-1 rounded">
            <Text
              className="text-white text-xs"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              S{item.season} E{item.episode}
            </Text>
          </View>
        )}
        {/* Progress bar */}
        {item.progress !== undefined && (
          <View className="absolute bottom-0 left-0 right-0 h-1 bg-white/30 rounded-b-lg overflow-hidden">
            <View
              className="h-full bg-red-600"
              style={{ width: `${item.progress}%` }}
            />
          </View>
        )}
      </View>
      <Text
        className="mt-2 text-primaryT text-sm"
        numberOfLines={1}
        style={{ fontFamily: "Poppins_400Regular" }}
        ellipsizeMode="tail"
      >
        {item.title}
      </Text>
      {item.type === "tv" && item.season && item.episode && (
        <Text
          className="text-[#666] text-xs"
          style={{ fontFamily: "Poppins_400Regular" }}
        >
          Season {item.season}, Ep {item.episode}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const WatchlistCard = ({ item }: { item: MediaItem }) => {
  const router = useRouter();
  const { width } = Dimensions.get("window");
  const cardWidth = (width - 48) / 2;
  const cardHeight = cardWidth * 1.5; // 2:3 aspect ratio (TMDB poster standard)

  return (
    <TouchableOpacity
      style={{ width: cardWidth, marginBottom: 24, marginHorizontal: 6 }}
      onPress={() => router.navigate("/podcast/123")}
      activeOpacity={0.8}
    >
      <Image
        source={item.image}
        style={{ width: cardWidth, height: cardHeight, borderRadius: 8 }}
        resizeMode="cover"
      />
      <Text
        className="mt-2 text-primaryT text-base"
        numberOfLines={1}
        style={{ fontFamily: "Poppins_700Bold" }}
        ellipsizeMode="tail"
      >
        {item.title}
      </Text>
    </TouchableOpacity>
  );
};

const MyMovies = () => {
  const handleViewMore = () => {
    // Navigate to full recently watched list
  };

  return (
    <ScrollView
      className="flex-1 w-full"
      contentContainerStyle={{ paddingBottom: 100, paddingHorizontal: 12 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Recently Watched Section */}
      <View className="mt-2 mb-6">
        <SectionHeader
          title="Continue Watching"
          showViewMore
          onViewMore={handleViewMore}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingRight: 12 }}
        >
          {recentlyWatched.map((item) => (
            <RecentlyWatchedCard key={item.id} item={item} />
          ))}
        </ScrollView>
      </View>

      {/* Watchlist Section */}
      <View>
        <SectionHeader title="Watchlist" />
        <View className="flex-row flex-wrap justify-center">
          {watchlist.map((item) => (
            <WatchlistCard key={item.id} item={item} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

export default MyMovies;
