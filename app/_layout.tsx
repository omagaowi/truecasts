import "~/global.css";

import {
  DarkTheme,
  DefaultTheme,
  Theme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import { StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as React from "react";
import { Platform } from "react-native";
import { NAV_THEME } from "~/lib/constants";
import { useColorScheme } from "~/lib/useColorScheme";
import { PortalHost } from "@rn-primitives/portal";
import { setAndroidNavigationBar } from "~/lib/android-navigation-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import PodcastsBar from "~/components/Podcasts/Bar";
import SearchBar from "~/components/Search/Bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import BottomSheet, { BottomSheetModalProvider, BottomSheetView } from "@gorhom/bottom-sheet";
import { useCallback, useMemo, useEffect } from "react";
import NowPlaying from "~/components/NowPlaying";
import DetailsBar from "~/components/Podcasts/DetailsBar";
import QualitySheet from "~/components/QualitySheet";
import PlayChoiceSheet from "~/components/PlayChoiceSheet";
import StreamManager from "~/components/StreamManager";
import {
  useFonts,
  Poppins_400Regular,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { colorScheme } from "nativewind";
import { playerSheetRef } from "~/lib/playerSheet";
import { initDownloadQueue } from "~/lib/downloadQueue";


const LIGHT_THEME: Theme = {
  ...DefaultTheme,
  colors: NAV_THEME.light,
};
const DARK_THEME: Theme = {
  ...DarkTheme,
  colors: NAV_THEME.dark,
};

export {
  ErrorBoundary,
} from "expo-router";

const usePlatformSpecificSetup = Platform.select({
  web: useSetWebBackgroundClassName,
  android: useSetAndroidNavigationBar,
  default: noop,
});

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_700Bold,
  });

  usePlatformSpecificSetup();
  const { isDarkColorScheme } = useColorScheme();

  const snapPoints = useMemo(() => ["1%", "100%"], []);

  const handleSheetChange = useCallback((index: number) => {}, []);



  useEffect(() => {
    colorScheme.set("dark");
    initDownloadQueue();
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
    <GestureHandlerRootView style={{ flex: 1 }}>
    <BottomSheetModalProvider>
      <ThemeProvider value={isDarkColorScheme ? DARK_THEME : LIGHT_THEME}>
        <StatusBar style={isDarkColorScheme ? "light" : "dark"} />
        <Stack screenOptions={{ animation: "fade" }}>
          <Stack.Screen
            name="index"
            options={{
              header: () => <PodcastsBar />,
            }}
          />
          <Stack.Screen name="welcome" options={{ headerShown: false, animation: "fade" }} />
          <Stack.Screen
            name="search"
            options={{
              header: () => <SearchBar />,
            }}
          />
          <Stack.Screen
            name="podcast/[id]"
            options={{
              header: () => <DetailsBar />,
            }}
          />
          <Stack.Screen
            name="movie/[id]"
            options={{
              header: () => <DetailsBar />,
            }}
          />
          <Stack.Screen
            name="series/[id]"
            options={{
              header: () => <DetailsBar />,
            }}
          />
          <Stack.Screen
            name="downloads"
            options={{
              header: () => <PodcastsBar title="Downloads" />,
            }}
          />
          <Stack.Screen
            name="history"
            options={{
              header: () => <DetailsBar />,
            }}
          />
        </Stack>
        <PortalHost />
        <QualitySheet />
        <PlayChoiceSheet />
        <StreamManager />
      </ThemeProvider>
      <BottomSheet
        activeOffsetY={[-1, 1]}
        failOffsetX={[-5, 5]}
        enableContentPanningGesture={true}
        detached={true}
        overDragResistanceFactor={0.5}
        ref={playerSheetRef}
        backgroundStyle={{
          backgroundColor: isDarkColorScheme ? "#000" : "#fff",
        }}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        onChange={handleSheetChange}
      >
        <BottomSheetView
          className="dark:bg-[#000]"
          style={styles.contentContainer}
        >
          <NowPlaying />
        </BottomSheetView>
      </BottomSheet>
    </BottomSheetModalProvider>
    </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const useIsomorphicLayoutEffect =
  Platform.OS === "web" && typeof window === "undefined"
    ? React.useEffect
    : React.useLayoutEffect;

function useSetWebBackgroundClassName() {
  useIsomorphicLayoutEffect(() => {
    document.documentElement.classList.add("bg-background");
  }, []);
}

function useSetAndroidNavigationBar() {
  React.useLayoutEffect(() => {
    setAndroidNavigationBar("dark");
  }, []);
}

const styles = StyleSheet.create({
  contentContainer: {
    backgroundColor: "#000",
    flex: 1,
    overflow: "hidden",
  },
});

function noop() {}
