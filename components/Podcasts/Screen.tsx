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
import { useRef } from "react";
import { useRouter } from "expo-router";
import { useLibraryStore } from "~/lib/libraryStore";
import { playFromHistory } from "~/lib/historyActions";
import HistoryCard from "~/components/History/HistoryCard";
import HistoryOptionsSheet, {
  HistoryOptionsSheetRef,
} from "~/components/History/HistoryOptionsSheet";

const CONTINUE_WATCHING_LIMIT = 10;
const HISTORY_CARD_WIDTH = 120;

type MediaItem = {
  id: string;
  title: string;
  image: ImageSourcePropType;
  type: "movie" | "tv";
  season?: number;
  episode?: number;
  progress?: number; // 0-100
};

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
  const router = useRouter();
  const history = useLibraryStore((s) => s.history);
  const optionsRef = useRef<HistoryOptionsSheetRef>(null);

  return (
    <ScrollView
      className="flex-1 w-full"
      contentContainerStyle={{ paddingBottom: 100, paddingHorizontal: 12 }}
      showsVerticalScrollIndicator={false}
    >
      {history.length > 0 && (
        <View className="mt-2 mb-6">
          <SectionHeader
            title="Continue Watching"
            showViewMore
            onViewMore={() => router.push("/history")}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingRight: 12 }}
          >
            {history.slice(0, CONTINUE_WATCHING_LIMIT).map((item) => (
              <View key={`${item.tmdb_id}-${item.season}-${item.episode}`} className="mr-3">
                <HistoryCard
                  item={item}
                  width={HISTORY_CARD_WIDTH}
                  onPress={() => playFromHistory(item)}
                  onLongPress={() => optionsRef.current?.present(item)}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Watchlist Section */}
      <View>
        <SectionHeader title="Watchlist" />
        <View className="flex-row flex-wrap justify-center">
          {watchlist.map((item) => (
            <WatchlistCard key={item.id} item={item} />
          ))}
        </View>
      </View>
      <HistoryOptionsSheet ref={optionsRef} />
    </ScrollView>
  );
};

export default MyMovies;
