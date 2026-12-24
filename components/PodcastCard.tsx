import { useRouter } from "expo-router";
import {
  Dimensions,
  Image,
  ImageSourcePropType,
  Text,
  TouchableOpacity,
} from "react-native";

type MediaItem = {
  title: string;
  image: ImageSourcePropType;
  key: string;
};

const MediaCard = ({ item }: { item: MediaItem }) => {
  const { width } = Dimensions.get("window");
  const cardWidth = (width - 48) / 2;
  const cardHeight = cardWidth * 1.5; // 2:3 aspect ratio (TMDB poster standard)
  const router = useRouter();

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

export default MediaCard;
