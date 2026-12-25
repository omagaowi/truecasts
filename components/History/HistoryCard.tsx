import { Image, Text, TouchableOpacity, View } from "react-native";
import { HistoryItem } from "~/lib/libraryStore";

interface HistoryCardProps {
  item: HistoryItem;
  width: number;
  onPress: () => void;
  onLongPress: () => void;
}

const HistoryCard = ({ item, width, onPress, onLongPress }: HistoryCardProps) => {
  const height = width * 1.5;
  const progress = item.duration > 0 ? Math.min(item.watch_timestamp / item.duration, 1) : 0;
  const isEpisode = item.season !== null && item.episode !== null;

  return (
    <TouchableOpacity
      style={{ width }}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      activeOpacity={0.8}
    >
      <View>
        {item.poster ? (
          <Image
            source={{ uri: item.poster }}
            style={{ width, height, borderRadius: 8, backgroundColor: "#1d1d1d" }}
            resizeMode="cover"
          />
        ) : (
          <View
            style={{ width, height, borderRadius: 8 }}
            className="bg-[#1d1d1d] items-center justify-center"
          >
            <Text className="text-[#666] text-xs">No Image</Text>
          </View>
        )}
        {isEpisode && (
          <View className="absolute top-2 right-2 bg-black/70 px-2 py-1 rounded">
            <Text className="text-white text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
              S{item.season} E{item.episode}
            </Text>
          </View>
        )}
        <View className="absolute bottom-0 left-0 right-0 h-1 bg-white/30 rounded-b-lg overflow-hidden">
          <View className="h-full bg-[#E53935]" style={{ width: `${progress * 100}%` }} />
        </View>
      </View>
      <Text
        className="mt-2 text-primaryT text-sm"
        numberOfLines={1}
        style={{ fontFamily: "Poppins_400Regular" }}
      >
        {item.title}
      </Text>
      {isEpisode && (
        <Text className="text-[#666] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
          Season {item.season}, Ep {item.episode}
        </Text>
      )}
    </TouchableOpacity>
  );
};

export default HistoryCard;
