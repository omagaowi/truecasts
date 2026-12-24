import * as React from "react";
import { View } from "react-native";
import BottomBar from "~/components/BottomBar";
import MyMovies from "~/components/Podcasts/Screen";

export default function Screen() {
  return (
    <View className="flex-1 justify-center relative items-center bg-secondary/30">
      <MyMovies />
      <BottomBar />
    </View>
  );
}
