import { Alert, ToastAndroid } from "react-native";
import { DownloadInput, useDownloadsStore } from "./downloadsStore";
import { pickFile, requestDownloadPermissions, runQueue } from "./downloadQueue";
import { addTorrent, getAudioInfo, selectFile } from "./api";

// Downloads play offline on the phone's own decoders, so audio conversion can't help there:
// check the picked source first and warn if it would play without sound
export async function startDownloadChecked(input: DownloadInput) {
  if (!input.magnet) return startDownload(input);
  ToastAndroid.show("Checking source…", ToastAndroid.SHORT);
  let unsupported: string | null = null;
  try {
    const torrent = await addTorrent(input.magnet);
    const file = pickFile(torrent.videoFiles, input);
    if (file) {
      await selectFile(torrent.infoHash, file.index);
      const audio = await getAudioInfo(torrent.infoHash, file.index);
      if (!audio.supported) unsupported = audio.labels.join(", ") || "this audio format";
    }
  } catch {
    // If the check fails, don't block the download
  }
  if (!unsupported) return startDownload(input);

  Alert.alert(
    "No sound offline",
    `This source's audio (${unsupported}) won't play on this phone when downloaded. Streaming it works, or pick another source to download.`,
    [
      { text: "Cancel", style: "cancel" },
      { text: "Download anyway", onPress: () => startDownload(input) },
    ]
  );
}

export async function startDownload(input: DownloadInput) {
  await requestDownloadPermissions();
  const added = useDownloadsStore.getState().enqueue(input);
  ToastAndroid.show(added ? "Added to downloads" : "Already in downloads", ToastAndroid.SHORT);
  runQueue();
}

// Queues every episode of a season; sources are picked by the queue when each one starts
export async function downloadSeason(
  base: Omit<DownloadInput, "season" | "episode" | "episode_title" | "magnet" | "details">,
  season: number,
  episodes: { episode: number; title: string | null; details: DownloadInput["details"] }[]
) {
  await requestDownloadPermissions();
  const { enqueue } = useDownloadsStore.getState();
  let added = 0;
  for (const ep of episodes) {
    const item = enqueue({
      ...base,
      season,
      episode: ep.episode,
      episode_title: ep.title,
      details: ep.details,
      magnet: null,
    });
    if (item) added++;
  }
  ToastAndroid.show(
    added > 0 ? `Queued ${added} episode${added === 1 ? "" : "s"}` : "Season already in downloads",
    ToastAndroid.SHORT
  );
  runQueue();
}
