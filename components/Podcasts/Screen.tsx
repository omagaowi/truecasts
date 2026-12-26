import {
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useRef } from "react";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useLibraryStore, WatchlistItem } from "~/lib/libraryStore";
import { playFromHistory } from "~/lib/historyActions";
import HistoryCard from "~/components/History/HistoryCard";
import HistoryOptionsSheet, {
  HistoryOptionsSheetRef,
} from "~/components/History/HistoryOptionsSheet";

const CONTINUE_WATCHING_LIMIT = 10;
const HISTORY_CARD_WIDTH = 120;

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

const WatchlistCard = ({ item }: { item: WatchlistItem }) => {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cardWidth = (width - 48) / 2;
  const cardHeight = cardWidth * 1.5; // 2:3 aspect ratio (TMDB poster standard)

  const confirmRemove = () =>
    Alert.alert("Remove from watchlist?", item.title, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => useLibraryStore.getState().removeFromWatchlist(item.tmdb_id, item.type),
      },
    ]);

  return (
    <TouchableOpacity
      style={{ width: cardWidth, marginBottom: 24, marginHorizontal: 6 }}
      onPress={() =>
        router.push(item.type === "movie" ? `/movie/${item.tmdb_id}` : `/series/${item.tmdb_id}`)
      }
      onLongPress={confirmRemove}
      delayLongPress={350}
      activeOpacity={0.8}
    >
      {item.poster ? (
        <Image
          source={{ uri: item.poster }}
          style={{ width: cardWidth, height: cardHeight, borderRadius: 8, backgroundColor: "#1d1d1d" }}
          resizeMode="cover"
        />
      ) : (
        <View
          style={{ width: cardWidth, height: cardHeight, borderRadius: 8 }}
          className="bg-[#1d1d1d] items-center justify-center"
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
    </TouchableOpacity>
  );
};

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const SectionEmpty = ({
  icon,
  title,
  message,
  onAction,
  card = true,
}: {
  icon: IconName;
  title: string;
  message: string;
  onAction: () => void;
  card?: boolean;
}) => (
  <View
    className={`items-center justify-center py-10 px-6 mx-1 ${card ? "bg-[#141414] rounded-lg" : ""}`}
  >
    <View className="w-14 h-14 rounded-full bg-[#2a2a2a] items-center justify-center mb-3">
      <Ionicons name={icon} size={28} color="#666" />
    </View>
    <Text className="text-[#888] text-base text-center mb-1" style={{ fontFamily: "Poppins_700Bold" }}>
      {title}
    </Text>
    <Text
      className="text-[#666] text-sm text-center mb-5 max-w-[260px]"
      style={{ fontFamily: "Poppins_400Regular" }}
    >
      {message}
    </Text>
    <TouchableOpacity
      onPress={onAction}
      activeOpacity={0.8}
      className="flex-row items-center bg-[#E53935] px-5 py-2.5 rounded-md"
    >
      <Ionicons name="search" size={16} color="#fff" />
      <Text className="text-white text-sm ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
        Find something to watch
      </Text>
    </TouchableOpacity>
  </View>
);

const MyMovies = () => {
  const router = useRouter();
  const history = useLibraryStore((s) => s.history);
  const watchlist = useLibraryStore((s) => s.watchlist);
  const optionsRef = useRef<HistoryOptionsSheetRef>(null);

  // Nothing watched or saved yet: one empty state instead of two empty sections
  if (history.length === 0 && watchlist.length === 0) {
    return (
      <View className="flex-1 w-full justify-center pb-[100px]">
        <SectionEmpty
          card={false}
          icon="film-outline"
          title="Nothing here yet"
          message="Movies and shows you watch or add to your watchlist will show up here."
          onAction={() => router.push("/search")}
        />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 w-full"
      contentContainerStyle={{ paddingBottom: 100, paddingHorizontal: 12 }}
      showsVerticalScrollIndicator={false}
    >
      <View className="mt-2 mb-6">
        <SectionHeader
          title="Continue Watching"
          showViewMore={history.length > CONTINUE_WATCHING_LIMIT}
          onViewMore={() => router.push("/history")}
        />
        {history.length === 0 ? (
          <SectionEmpty
            icon="time-outline"
            title="No items here"
            message="Movies and episodes you start watching will show up here."
            onAction={() => router.push("/search")}
          />
        ) : (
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
        )}
      </View>

      <View>
        <SectionHeader title="Watchlist" />
        {watchlist.length === 0 ? (
          <SectionEmpty
            icon="bookmark-outline"
            title="No items here"
            message="Tap + on any movie or series to save it to your watchlist."
            onAction={() => router.push("/search")}
          />
        ) : (
          <View className="flex-row flex-wrap">
            {watchlist.map((item) => (
              <WatchlistCard key={`${item.type}-${item.tmdb_id}`} item={item} />
            ))}
          </View>
        )}
      </View>
      <HistoryOptionsSheet ref={optionsRef} />
    </ScrollView>
  );
};

export default MyMovies;
