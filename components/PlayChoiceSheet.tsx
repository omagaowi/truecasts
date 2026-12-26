import { useCallback, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
  BottomSheetModal,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import { getPendingChoice, playChoiceSheetRef } from "~/lib/playback";
import { openQualitySheet } from "~/lib/qualitySheet";
import { startLocalPlayback } from "./StreamManager";
import { useLibraryStore } from "~/lib/libraryStore";
import { EPISODE_RESUME_THRESHOLD, MOVIE_RESUME_THRESHOLD } from "~/lib/playTarget";

// Episode taps don't carry a resume point, so fall back to the saved history position
function savedResumePoint(tmdbId: number, season: number | null, episode: number | null) {
  const entry = useLibraryStore
    .getState()
    .history.find((h) => h.tmdb_id === tmdbId && h.season === season && h.episode === episode);
  if (!entry || entry.duration <= 0) return undefined;
  const threshold = season === null ? MOVIE_RESUME_THRESHOLD : EPISODE_RESUME_THRESHOLD;
  return entry.watch_timestamp / entry.duration < threshold ? entry.watch_timestamp : undefined;
}

type IconName = React.ComponentProps<typeof Ionicons>["name"];

const Option = ({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
}) => (
  <TouchableOpacity activeOpacity={0.7} onPress={onPress} className="flex-row items-center px-5 py-4">
    <View className="w-10 h-10 rounded-full bg-[#1d1d1d] items-center justify-center">
      <Ionicons name={icon} size={20} color="#E53935" />
    </View>
    <View className="ml-4 flex-1">
      <Text className="text-primaryT text-base" style={{ fontFamily: "Poppins_700Bold" }}>
        {label}
      </Text>
      <Text className="text-[#666] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
        {hint}
      </Text>
    </View>
  </TouchableOpacity>
);

const PlayChoiceSheet = () => {
  const [choice, setChoice] = useState(getPendingChoice());

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
    ),
    []
  );

  const playDownload = () => {
    playChoiceSheetRef.current?.dismiss();
    if (!choice?.download.file_uri) return;
    const { params, download } = choice;
    const isEpisode = params.type === "episode";
    const season = isEpisode ? params.season ?? null : null;
    const episode = isEpisode ? params.episode ?? null : null;
    startLocalPlayback(
      download.file_uri!,
      isEpisode ? `${params.title} S${params.season}E${params.episode}` : params.title,
      {
        tmdb_id: params.tmdbId,
        title: params.title,
        poster: params.poster,
        season,
        episode,
        episodeTitle: params.episodeTitle ?? download.episode_title ?? undefined,
        resumeFrom: params.resumeFrom ?? savedResumePoint(params.tmdbId, season, episode),
      }
    );
  };

  const stream = () => {
    playChoiceSheetRef.current?.dismiss();
    if (choice) openQualitySheet(choice.params);
  };

  const isEpisode = choice?.params.type === "episode";

  return (
    <BottomSheetModal
      ref={playChoiceSheetRef}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: "#111" }}
      handleIndicatorStyle={{ backgroundColor: "#444" }}
      onChange={(index) => {
        if (index === 0) setChoice(getPendingChoice());
      }}
    >
      <BottomSheetView style={{ paddingBottom: 30 }}>
        {choice && (
          <View className="px-5 mb-2">
            <Text className="text-primaryT text-lg" style={{ fontFamily: "Poppins_700Bold" }} numberOfLines={1}>
              {choice.params.title}
            </Text>
            {isEpisode && (
              <Text className="text-[#666] text-sm" style={{ fontFamily: "Poppins_400Regular" }}>
                Season {choice.params.season}, Episode {choice.params.episode}
              </Text>
            )}
          </View>
        )}
        <Option
          icon="download-outline"
          label="Play download"
          hint="Plays the saved file, works offline"
          onPress={playDownload}
        />
        <Option
          icon="cloud-outline"
          label="Stream"
          hint="Pick a source and stream it"
          onPress={stream}
        />
      </BottomSheetView>
    </BottomSheetModal>
  );
};

export default PlayChoiceSheet;
