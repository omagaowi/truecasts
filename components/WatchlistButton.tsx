import { TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsInWatchlist, useLibraryStore, WatchlistInput } from "~/lib/libraryStore";

const WatchlistButton = ({ item }: { item: WatchlistInput }) => {
  const saved = useIsInWatchlist(item.tmdb_id, item.type);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => useLibraryStore.getState().toggleWatchlist(item)}
      accessibilityLabel={saved ? "Remove from watchlist" : "Add to watchlist"}
      className="bg-[#1d1d1d] items-center justify-center rounded-md mx-[7px] w-[70px] h-[45px]"
    >
      <Ionicons name={saved ? "checkmark" : "add"} size={24} color="#E53935" />
    </TouchableOpacity>
  );
};

export default WatchlistButton;
