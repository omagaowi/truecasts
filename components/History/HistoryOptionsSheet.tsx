import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { HistoryItem, useLibraryStore } from "~/lib/libraryStore";
import { historyDetailsPath, playFromHistory } from "~/lib/historyActions";

export interface HistoryOptionsSheetRef {
  present: (item: HistoryItem) => void;
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const Option = ({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) => (
  <TouchableOpacity
    activeOpacity={0.7}
    onPress={onPress}
    className="flex-row items-center px-5 py-4"
  >
    <Ionicons name={icon} size={20} color={destructive ? "#F44336" : "#E53935"} />
    <Text
      className={`ml-4 text-base ${destructive ? "text-[#F44336]" : "text-primaryT"}`}
      style={{ fontFamily: "Poppins_400Regular" }}
    >
      {label}
    </Text>
  </TouchableOpacity>
);

const HistoryOptionsSheet = forwardRef<HistoryOptionsSheetRef>((_, ref) => {
  const sheetRef = useRef<BottomSheetModal>(null);
  const [item, setItem] = useState<HistoryItem | null>(null);
  const router = useRouter();

  useImperativeHandle(ref, () => ({
    present: (next) => {
      setItem(next);
      sheetRef.current?.present();
    },
  }));

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    []
  );

  const run = (action: (target: HistoryItem) => void) => {
    if (!item) return;
    sheetRef.current?.dismiss();
    action(item);
  };

  const isMovie = item?.season === null;

  return (
    <BottomSheetModal
      ref={sheetRef}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: "#111" }}
      handleIndicatorStyle={{ backgroundColor: "#444" }}
    >
      <BottomSheetView style={{ paddingBottom: 30 }}>
        {item && (
          <View className="px-5 mb-2">
            <Text
              className="text-primaryT text-lg"
              style={{ fontFamily: "Poppins_700Bold" }}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {!isMovie && (
              <Text className="text-[#666] text-sm" style={{ fontFamily: "Poppins_400Regular" }}>
                Season {item.season}, Episode {item.episode}
              </Text>
            )}
          </View>
        )}
        <Option icon="play" label="Resume playback" onPress={() => run((t) => playFromHistory(t))} />
        <Option
          icon="refresh"
          label="Watch from beginning"
          onPress={() => run((t) => playFromHistory(t, true))}
        />
        <Option
          icon={isMovie ? "film-outline" : "tv-outline"}
          label={isMovie ? "Go to movie" : "Go to series"}
          onPress={() => run((t) => router.push(historyDetailsPath(t)))}
        />
        <Option
          icon="trash-outline"
          label="Remove from history"
          destructive
          onPress={() =>
            run((t) => useLibraryStore.getState().removeFromHistory(t.tmdb_id, t.season, t.episode))
          }
        />
      </BottomSheetView>
    </BottomSheetModal>
  );
});

export default HistoryOptionsSheet;
