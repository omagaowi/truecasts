import "~/global.css";

import {
  DarkTheme,
  DefaultTheme,
  Theme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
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
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { useEffect } from "react";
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
import { initDownloadQueue } from "~/lib/downloadQueue";
import { initConnectivity } from "~/lib/connectivity";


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

  useEffect(() => {
    colorScheme.set("dark");
    initDownloadQueue();
    initConnectivity();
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

function noop() {}
