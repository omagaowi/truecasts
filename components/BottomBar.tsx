import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Download, HomeIcon, Search } from "lucide-react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ACTIVE = "#E53935";
const INACTIVE = "#a1a1a1";

const TABS = [
  { label: "Home", path: "/", Icon: HomeIcon },
  { label: "Search", path: "/search", Icon: Search },
  { label: "Downloads", path: "/downloads", Icon: Download },
] as const;

export default function BottomBar() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View
      className="
        absolute w-[100%] flex-row justify-around items-center
        bg-[#fff]
        dark:bg-[black]
        native:bottom-0
        shadow-xl
      "
      style={{ height: 70 + insets.bottom, paddingBottom: insets.bottom }}
    >
      {TABS.map(({ label, path, Icon }) => {
        const active = pathname === path;
        const color = active ? ACTIVE : INACTIVE;
        return (
          <TouchableOpacity
            key={path}
            className="flex items-center justify-center h-[100%] w-[33.3%]"
            onPress={() => router.navigate(path)}
          >
            <Icon size={20} color={color} />
            <Text
              className="text-[13px] mt-1"
              style={{ color, fontFamily: active ? "Poppins_700Bold" : "Poppins_400Regular" }}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
