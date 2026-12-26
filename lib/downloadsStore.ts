import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type DownloadStatus =
  | "queued"
  | "preparing"
  | "downloading"
  | "paused"
  | "completed"
  | "failed";

// Saved at download time so the downloads view works offline
export interface DownloadDetails {
  overview: string;
  year: string;
  genres: string[];
  episode_overview?: string;
  episode_still?: string | null;
  runtime?: number | null;
}

export interface DownloadItem {
  id: string;
  tmdb_id: number;
  type: "movie" | "tv";
  title: string;
  poster: string | null;
  season: number | null;
  episode: number | null;
  episode_title: string | null;
  details: DownloadDetails | null;
  // null when queued from a whole season; the queue auto-picks a source when it starts
  magnet: string | null;
  info_hash: string | null;
  file_index: number | null;
  file_name: string | null;
  // Whether the phone's own player can decode the audio; false/unknown plays in VLC. Missing on old items.
  audio_supported?: boolean | null;
  status: DownloadStatus;
  bytes_downloaded: number;
  bytes_total: number;
  temp_path: string | null;
  file_uri: string | null;
  error: string | null;
  created_at: string;
  edited_at: string;
  account_id: string | null;
}

export type DownloadInput = Pick<
  DownloadItem,
  | "tmdb_id"
  | "type"
  | "title"
  | "poster"
  | "season"
  | "episode"
  | "episode_title"
  | "details"
  | "magnet"
>;

export const downloadId = (tmdbId: number, season: number | null, episode: number | null) =>
  season !== null && episode !== null ? `tv:${tmdbId}:${season}:${episode}` : `movie:${tmdbId}`;

interface DownloadsState {
  items: DownloadItem[];
  enqueue: (input: DownloadInput) => DownloadItem | null;
  update: (id: string, patch: Partial<DownloadItem>) => void;
  remove: (id: string) => void;
}

const now = () => new Date().toISOString();

export const useDownloadsStore = create<DownloadsState>()(
  persist(
    (set, get) => ({
      items: [],

      // Returns null if this title/episode is already queued or downloaded
      enqueue: (input) => {
        const id = downloadId(input.tmdb_id, input.season, input.episode);
        if (get().items.some((d) => d.id === id)) return null;
        const timestamp = now();
        const item: DownloadItem = {
          ...input,
          id,
          info_hash: null,
          file_index: null,
          file_name: null,
          audio_supported: null,
          status: "queued",
          bytes_downloaded: 0,
          bytes_total: 0,
          temp_path: null,
          file_uri: null,
          error: null,
          created_at: timestamp,
          edited_at: timestamp,
          account_id: null,
        };
        set((state) => ({ items: [...state.items, item] }));
        return item;
      },

      update: (id, patch) =>
        set((state) => ({
          items: state.items.map((d) => (d.id === id ? { ...d, ...patch, edited_at: now() } : d)),
        })),

      remove: (id) => set((state) => ({ items: state.items.filter((d) => d.id !== id) })),
    }),
    {
      name: "truestream-downloads",
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

export const useDownload = (id: string) =>
  useDownloadsStore((s) => s.items.find((d) => d.id === id));

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

export function downloadStatusText(item: DownloadItem): string {
  const pct =
    item.bytes_total > 0 ? Math.floor((item.bytes_downloaded / item.bytes_total) * 100) : 0;
  switch (item.status) {
    case "queued":
      return "Queued";
    case "preparing":
      return "Preparing…";
    case "downloading":
      return item.bytes_total > 0
        ? `Downloading • ${pct}% • ${formatBytes(item.bytes_downloaded)} / ${formatBytes(item.bytes_total)}`
        : "Downloading…";
    case "paused":
      return `Paused • ${pct}%`;
    case "failed":
      return "Failed • tap to retry";
    case "completed":
      return `Downloaded • ${formatBytes(item.bytes_total)}`;
  }
}

// Nearest completed downloads before/after an episode, skipping gaps and crossing seasons
export function downloadedNeighbors(
  tmdbId: number,
  season: number,
  episode: number
): { prev: DownloadItem | null; next: DownloadItem | null } {
  const order = (d: DownloadItem) => d.season! * 10000 + d.episode!;
  const current = season * 10000 + episode;
  const done = useDownloadsStore
    .getState()
    .items.filter(
      (d) =>
        d.tmdb_id === tmdbId &&
        d.status === "completed" &&
        d.file_uri &&
        d.season !== null &&
        d.episode !== null
    )
    .sort((a, b) => order(a) - order(b));
  return {
    prev: [...done].reverse().find((d) => order(d) < current) ?? null,
    next: done.find((d) => order(d) > current) ?? null,
  };
}
