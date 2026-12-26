import {
  Alert,
  Dimensions,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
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
  const cardWidth = (Dimensions.get("window").width - 48) / 2;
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

const EmptyLibrary = () => (
  <View className="items-center justify-center py-24 px-6">
    <View className="w-16 h-16 rounded-full bg-[#2a2a2a] items-center justify-center mb-4">
      <Ionicons name="film-outline" size={32} color="#666" />
    </View>
    <Text className="text-[#888] text-base text-center mb-2" style={{ fontFamily: "Poppins_700Bold" }}>
      Your library is empty
    </Text>
    <Text
      className="text-[#666] text-sm text-center max-w-[260px]"
      style={{ fontFamily: "Poppins_400Regular" }}
    >
      Search for a movie or show, then play it or tap + to add it to your watchlist.
    </Text>
  </View>
);

const MyMovies = () => {
  const router = useRouter();
  const history = useLibraryStore((s) => s.history);
  const watchlist = useLibraryStore((s) => s.watchlist);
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

      {watchlist.length > 0 && (
        <View className={history.length > 0 ? "" : "mt-2"}>
          <SectionHeader title="Watchlist" />
          <View className="flex-row flex-wrap">
            {watchlist.map((item) => (
              <WatchlistCard key={`${item.type}-${item.tmdb_id}`} item={item} />
            ))}
          </View>
        </View>
      )}

      {history.length === 0 && watchlist.length === 0 && <EmptyLibrary />}
      <HistoryOptionsSheet ref={optionsRef} />
    </ScrollView>
  );
};

export default MyMovies;
