import { useEffect, useRef } from "react";
import {
  Animated,
  View,
  useWindowDimensions,
} from "react-native";

const SkeletonCard = () => {
  const { width } = useWindowDimensions();
  const cardWidth = (width - 48) / 2;
  const cardHeight = cardWidth * 1.5;

  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.7,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return (
    <View style={{ width: cardWidth, marginBottom: 24, marginHorizontal: 6 }}>
      <Animated.View
        style={{
          width: cardWidth,
          height: cardHeight,
          borderRadius: 8,
          backgroundColor: "#333",
          opacity,
        }}
      />
      <Animated.View
        style={{
          width: cardWidth * 0.8,
          height: 16,
          borderRadius: 4,
          backgroundColor: "#333",
          marginTop: 8,
          opacity,
        }}
      />
      <Animated.View
        style={{
          width: cardWidth * 0.5,
          height: 12,
          borderRadius: 4,
          backgroundColor: "#333",
          marginTop: 6,
          opacity,
        }}
      />
    </View>
  );
};

export const SkeletonCardRow = ({ count = 6 }: { count?: number }) => (
  <View className="flex-row flex-wrap justify-center">
    {Array.from({ length: count }).map((_, i) => (
      <SkeletonCard key={i} />
    ))}
  </View>
);

export default SkeletonCard;
