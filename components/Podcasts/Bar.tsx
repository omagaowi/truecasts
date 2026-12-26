import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PodcastsBar = ({ title = "My Movies & TV" }: { title?: string }) => {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={{ paddingTop: insets.top }}
      className="w-full pl-[30px] justify-center h-[100px] bg-[#fff] dark:bg-[#000]"
    >
      <Text
        style={{ fontFamily: "Poppins_700Bold" }}
        className="font-bold text-[22px] text-primaryT"
      >
        {title}
      </Text>
    </View>
  );
};

export default PodcastsBar;
