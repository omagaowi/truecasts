import * as React from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { useAppStore } from "~/lib/appStore";

export default function Screen() {
  const router = useRouter();

  return (
    <View className="flex-1 flex flex-col items-center justify-center relative bg-secondary/30">
      <Image
        source={require("../assets/images/icon.png")}
        className="w-[130px] h-[130px] mt-[-100px] rounded-lg"
      />
      <Text
        className="font-semibold text-[#e3e3e3]"
        style={{ fontFamily: "Poppins_700Bold", fontSize: 28 }}
      >
        Welcome to TrueStream
      </Text>
      <Text
        className="font-semibold w-[95%] text-center text-[#ababab] mt-[10px]"
        style={{ fontFamily: "Poppins_400Regular", fontSize: 18 }}
      >
        Stream movies and TV shows from anywhere. Find any title and watch
        instantly
      </Text>
      <TouchableOpacity
        onPress={() => {
          useAppStore.getState().markWelcomeSeen();
          router.replace("/");
        }}
        className="w-[90%] absolute bottom-[47px] rounded-md flex items-center justify-center h-[50px] bg-[#E53935]"
      >
        <Text
          className="text-[#e3e3e3]"
          style={{ fontFamily: "Poppins_400Regular", fontSize: 19 }}
        >
          Get Started
        </Text>
      </TouchableOpacity>
    </View>
  );
}
