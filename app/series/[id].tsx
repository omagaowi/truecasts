import * as React from "react";
import { View } from "react-native";
import BottomBar from "~/components/BottomBar";
import SeriesDetails from "~/components/Series/DetailsScreen";

export default function SeriesDetailsScreen() {
  return (
    <View className="flex-1 relative items-center bg-secondary/30">
      <SeriesDetails />
      <BottomBar />
    </View>
  );
}
