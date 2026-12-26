import { useRef } from "react";
import {
  FlatList,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import BottomBar from "~/components/BottomBar";
import HistoryCard from "~/components/History/HistoryCard";
import HistoryOptionsSheet, {
  HistoryOptionsSheetRef,
} from "~/components/History/HistoryOptionsSheet";
import { useLibraryStore } from "~/lib/libraryStore";
import { playFromHistory } from "~/lib/historyActions";

const H_PADDING = 18;
const GAP = 12;

const EmptyHistory = () => (
  <View className="flex-1 items-center justify-center py-24 px-6">
    <View className="w-16 h-16 rounded-full bg-[#2a2a2a] items-center justify-center mb-4">
      <Ionicons name="time-outline" size={32} color="#666" />
    </View>
    <Text className="text-[#888] text-base text-center mb-2" style={{ fontFamily: "Poppins_700Bold" }}>
      Nothing here yet
    </Text>
    <Text
      className="text-[#666] text-sm text-center max-w-[250px]"
      style={{ fontFamily: "Poppins_400Regular" }}
    >
      Movies and episodes you watch will show up here.
    </Text>
  </View>
);

export default function HistoryScreen() {
  const history = useLibraryStore((s) => s.history);
  const optionsRef = useRef<HistoryOptionsSheetRef>(null);
  const { width } = useWindowDimensions();
  const cardWidth = (width - H_PADDING * 2 - GAP) / 2;

  return (
    <View className="flex-1 relative bg-secondary/30">
      <FlatList
        data={history}
        keyExtractor={(item) => `${item.tmdb_id}-${item.season}-${item.episode}`}
        numColumns={2}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ paddingHorizontal: H_PADDING, paddingBottom: 120, flexGrow: 1 }}
        ListHeaderComponent={
          <Text
            className="text-primaryT text-xl mb-4"
            style={{ fontFamily: "Poppins_700Bold" }}
          >
            Continue Watching
          </Text>
        }
        ListEmptyComponent={<EmptyHistory />}
        renderItem={({ item }) => (
          <View className="mb-6">
            <HistoryCard
              item={item}
              width={cardWidth}
              onPress={() => playFromHistory(item)}
              onLongPress={() => optionsRef.current?.present(item)}
            />
          </View>
        )}
        showsVerticalScrollIndicator={false}
      />
      <HistoryOptionsSheet ref={optionsRef} />
      <BottomBar />
    </View>
  );
}
