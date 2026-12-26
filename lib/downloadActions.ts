import { ToastAndroid } from "react-native";
import { DownloadInput, useDownloadsStore } from "./downloadsStore";
import { requestDownloadPermissions, runQueue } from "./downloadQueue";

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
