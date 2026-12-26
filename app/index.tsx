import * as React from "react";
import { View } from "react-native";
import { Redirect } from "expo-router";
import { useAppStore } from "~/lib/appStore";
import BottomBar from "~/components/BottomBar";
import MyMovies from "~/components/Podcasts/Screen";

export default function Screen() {
  const hasSeenWelcome = useAppStore((s) => s.hasSeenWelcome);
  const [hydrated, setHydrated] = React.useState(useAppStore.persist.hasHydrated());

  React.useEffect(() => {
    if (hydrated) return;
    return useAppStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);

  // Wait for the saved flag before deciding, so returning users never see the welcome flash
  if (!hydrated) return <View className="flex-1 bg-secondary/30" />;
  if (!hasSeenWelcome) return <Redirect href="/welcome" />;

  return (
    <View className="flex-1 justify-center relative items-center bg-secondary/30">
      <MyMovies />
      <BottomBar />
    </View>
  );
}
