import { Alert, Image, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import BottomBar from "~/components/BottomBar";
import { DownloadItem, downloadStatusText, useDownloadsStore } from "~/lib/downloadsStore";
import {
  cancelDownload,
  deleteDownload,
  pauseDownload,
  resumeDownload,
  retryDownload,
} from "~/lib/downloadQueue";

const H_PADDING = 18;
const GAP = 12;

type IconName = React.ComponentProps<typeof Ionicons>["name"];

interface LibraryEntry {
  key: string;
  type: "movie" | "tv";
  tmdb_id: number;
  title: string;
  poster: string | null;
  items: DownloadItem[];
}

const Poster = ({ uri, width, height }: { uri: string | null; width: number; height: number }) =>
  uri ? (
    <Image
      source={{ uri }}
      style={{ width, height, borderRadius: 8, backgroundColor: "#1d1d1d" }}
      resizeMode="cover"
    />
  ) : (
    <View style={{ width, height, borderRadius: 8 }} className="bg-[#1d1d1d] items-center justify-center">
      <Text className="text-[#666] text-xs">No Image</Text>
    </View>
  );

const ActionButton = ({ icon, onPress, color = "#fff" }: { icon: IconName; onPress: () => void; color?: string }) => (
  <TouchableOpacity
    onPress={onPress}
    hitSlop={8}
    className="w-9 h-9 rounded-full bg-[#1d1d1d] items-center justify-center ml-2"
  >
    <Ionicons name={icon} size={18} color={color} />
  </TouchableOpacity>
);

const ActiveRow = ({ item }: { item: DownloadItem }) => {
  const progress = item.bytes_total > 0 ? item.bytes_downloaded / item.bytes_total : 0;

  const confirmCancel = () =>
    Alert.alert("Cancel download?", item.title, [
      { text: "Keep", style: "cancel" },
      { text: "Cancel download", style: "destructive", onPress: () => cancelDownload(item.id) },
    ]);

  return (
    <View className="flex-row items-center mb-4">
      <Poster uri={item.poster} width={48} height={72} />
      <View className="flex-1 ml-3">
        <Text className="text-primaryT text-sm" style={{ fontFamily: "Poppins_700Bold" }} numberOfLines={1}>
          {item.title}
        </Text>
        {item.season !== null && (
          <Text className="text-[#888] text-xs" style={{ fontFamily: "Poppins_400Regular" }} numberOfLines={1}>
            S{item.season} E{item.episode}
            {item.episode_title ? ` • ${item.episode_title}` : ""}
          </Text>
        )}
        <View className="h-1 bg-white/15 rounded-full overflow-hidden mt-2">
          <View className="h-full bg-[#E53935]" style={{ width: `${progress * 100}%` }} />
        </View>
        <Text
          className={`text-xs mt-1 ${item.status === "failed" ? "text-[#F44336]" : "text-[#888]"}`}
          style={{ fontFamily: "Poppins_400Regular" }}
          numberOfLines={1}
        >
          {item.status === "failed" && item.error ? `Failed • ${item.error}` : downloadStatusText(item)}
        </Text>
      </View>
      {(item.status === "downloading" || item.status === "preparing") && (
        <ActionButton icon="pause" onPress={() => pauseDownload(item.id)} />
      )}
      {item.status === "paused" && <ActionButton icon="play" onPress={() => resumeDownload(item.id)} />}
      {item.status === "failed" && <ActionButton icon="refresh" onPress={() => retryDownload(item.id)} />}
      <ActionButton icon="close" onPress={confirmCancel} />
    </View>
  );
};

const LibraryCard = ({ entry, width }: { entry: LibraryEntry; width: number }) => {
  const router = useRouter();
  const count = entry.items.length;

  const confirmDelete = () =>
    Alert.alert(
      entry.type === "movie" ? "Delete download?" : `Delete ${count} episode${count === 1 ? "" : "s"}?`,
      entry.title,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            for (const item of entry.items) await deleteDownload(item.id);
          },
        },
      ]
    );

  return (
    <TouchableOpacity
      style={{ width }}
      activeOpacity={0.8}
      onPress={() =>
        router.push({
          pathname: entry.type === "movie" ? "/movie/[id]" : "/series/[id]",
          params: { id: entry.tmdb_id, downloads: "1" },
        })
      }
      onLongPress={confirmDelete}
      delayLongPress={350}
    >
      <Poster uri={entry.poster} width={width} height={width * 1.5} />
      <Text className="mt-2 text-primaryT text-base" style={{ fontFamily: "Poppins_700Bold" }} numberOfLines={1}>
        {entry.title}
      </Text>
      <Text className="text-[#666] text-xs" style={{ fontFamily: "Poppins_400Regular" }}>
        {entry.type === "movie" ? "Movie" : `${count} episode${count === 1 ? "" : "s"}`}
      </Text>
    </TouchableOpacity>
  );
};

const EmptyDownloads = ({ onBrowse }: { onBrowse: () => void }) => (
  <View className="items-center justify-center py-24 px-6">
    <View className="w-16 h-16 rounded-full bg-[#2a2a2a] items-center justify-center mb-4">
      <Ionicons name="download-outline" size={32} color="#666" />
    </View>
    <Text className="text-[#888] text-base text-center mb-2" style={{ fontFamily: "Poppins_700Bold" }}>
      No downloads yet
    </Text>
    <Text
      className="text-[#666] text-sm text-center mb-6 max-w-[260px]"
      style={{ fontFamily: "Poppins_400Regular" }}
    >
      Tap the download icon on any movie or episode to watch it offline.
    </Text>
    <TouchableOpacity
      onPress={onBrowse}
      activeOpacity={0.8}
      className="flex-row items-center bg-[#E53935] px-5 py-2.5 rounded-md"
    >
      <Ionicons name="search" size={16} color="#fff" />
      <Text className="text-white text-sm ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
        Find something to watch
      </Text>
    </TouchableOpacity>
  </View>
);

export default function DownloadsScreen() {
  const router = useRouter();
  const items = useDownloadsStore((s) => s.items);
  const { width } = useWindowDimensions();
  const cardWidth = (width - H_PADDING * 2 - GAP) / 2;

  const active = items.filter((d) => d.status !== "completed");
  const library: LibraryEntry[] = [];
  for (const item of items) {
    if (item.status !== "completed") continue;
    const key = `${item.type}:${item.tmdb_id}`;
    const entry = library.find((e) => e.key === key);
    if (entry) entry.items.push(item);
    else
      library.push({
        key,
        type: item.type,
        tmdb_id: item.tmdb_id,
        title: item.title,
        poster: item.poster,
        items: [item],
      });
  }

  return (
    <View className="flex-1 relative bg-secondary/30">
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: H_PADDING, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        {items.length === 0 && <EmptyDownloads onBrowse={() => router.push("/search")} />}

        {active.length > 0 && (
          <View className="mt-2 mb-6">
            <Text className="text-primaryT text-xl mb-4" style={{ fontFamily: "Poppins_700Bold" }}>
              Downloading
            </Text>
            {active.map((item) => (
              <ActiveRow key={item.id} item={item} />
            ))}
          </View>
        )}

        {library.length > 0 && (
          <View className="mt-2">
            <Text className="text-primaryT text-xl mb-4" style={{ fontFamily: "Poppins_700Bold" }}>
              Downloaded
            </Text>
            <View className="flex-row flex-wrap" style={{ gap: GAP }}>
              {library.map((entry) => (
                <View key={entry.key} className="mb-4">
                  <LibraryCard entry={entry} width={cardWidth} />
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
      <BottomBar />
    </View>
  );
}
