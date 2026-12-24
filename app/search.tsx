import * as React from "react";
import { View } from "react-native";
import BottomBar from "~/components/BottomBar";
import Search from "~/components/Search/Screen";

export default function Screen() {
  return (
    <View className="flex-1 justify-center relative items-center bg-secondary/30">
      <Search />
      <BottomBar />
    </View>
  );
}
