import { View } from "react-native";

// Thin red bar pinned to the bottom of a poster or thumbnail; parent must be position: relative
const WatchProgressBar = ({ fraction }: { fraction: number }) => (
  <View className="absolute bottom-0 left-0 right-0 h-1 bg-white/30 rounded-b-lg overflow-hidden">
    <View
      className="h-full bg-[#E53935]"
      style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%` }}
    />
  </View>
);

export default WatchProgressBar;
