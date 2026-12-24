import * as React from "react";
import { View } from "react-native";
import BottomBar from "~/components/BottomBar";
import MovieDetails from "~/components/Movie/DetailsScreen";

export default function MovieDetailsScreen() {
  return (
    <View className="flex-1 relative items-center bg-secondary/30">
      <MovieDetails />
      <BottomBar />
    </View>
  );
}
