import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

export interface HistoryItem {
  tmdb_id: number;
  title: string;
  poster: string | null;
  season: number | null;
  episode: number | null;
  episode_title: string | null;
  watch_timestamp: number;
  duration: number;
  created_at: string;
  edited_at: string;
  account_id: string | null;
}

export interface WatchlistItem {
  tmdb_id: number;
  type: "movie" | "tv";
  title: string;
  poster: string | null;
  created_at: string;
  edited_at: string;
  account_id: string | null;
}

export interface RecentItem {
  tmdb_id: number;
  type: "movie" | "tv";
  title: string;
  poster: string | null;
  year: string;
  opened_at: string;
  account_id: string | null;
}

const RECENT_LIMIT = 20;

export type HistoryInput = Pick<
  HistoryItem,
  | "tmdb_id"
  | "title"
  | "poster"
  | "season"
  | "episode"
  | "episode_title"
  | "watch_timestamp"
  | "duration"
>;

export type WatchlistInput = Pick<WatchlistItem, "tmdb_id" | "type" | "title" | "poster">;

interface LibraryState {
  history: HistoryItem[];
  watchlist: WatchlistItem[];
  recent: RecentItem[];
  addRecent: (input: Omit<RecentItem, "opened_at" | "account_id">) => void;
  saveProgress: (input: HistoryInput) => void;
  removeFromHistory: (tmdbId: number, season: number | null, episode: number | null) => void;
  addToWatchlist: (input: WatchlistInput) => void;
  removeFromWatchlist: (tmdbId: number, type: "movie" | "tv") => void;
  toggleWatchlist: (input: WatchlistInput) => void;
}

const sameEntry = (
  item: HistoryItem,
  tmdbId: number,
  season: number | null,
  episode: number | null
) => item.tmdb_id === tmdbId && item.season === season && item.episode === episode;

const now = () => new Date().toISOString();

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      history: [],
      watchlist: [],
      recent: [],

      addRecent: (input) =>
        set((state) => ({
          recent: [
            { ...input, opened_at: now(), account_id: null },
            ...state.recent.filter((r) => !(r.tmdb_id === input.tmdb_id && r.type === input.type)),
          ].slice(0, RECENT_LIMIT),
        })),

      saveProgress: (input) =>
        set((state) => {
          const existing = state.history.find((h) =>
            sameEntry(h, input.tmdb_id, input.season, input.episode)
          );
          const rest = state.history.filter(
            (h) => !sameEntry(h, input.tmdb_id, input.season, input.episode)
          );
          const timestamp = now();
          const item: HistoryItem = {
            ...input,
            created_at: existing?.created_at ?? timestamp,
            edited_at: timestamp,
            account_id: existing?.account_id ?? null,
          };
          return { history: [item, ...rest] };
        }),

      removeFromHistory: (tmdbId, season, episode) =>
        set((state) => ({
          history: state.history.filter((h) => !sameEntry(h, tmdbId, season, episode)),
        })),

      addToWatchlist: (input) =>
        set((state) => {
          const existing = state.watchlist.find(
            (w) => w.tmdb_id === input.tmdb_id && w.type === input.type
          );
          if (existing) return state;
          const timestamp = now();
          const item: WatchlistItem = {
            ...input,
            created_at: timestamp,
            edited_at: timestamp,
            account_id: null,
          };
          return { watchlist: [item, ...state.watchlist] };
        }),

      removeFromWatchlist: (tmdbId, type) =>
        set((state) => ({
          watchlist: state.watchlist.filter((w) => !(w.tmdb_id === tmdbId && w.type === type)),
        })),

      toggleWatchlist: (input) => {
        const exists = get().watchlist.some(
          (w) => w.tmdb_id === input.tmdb_id && w.type === input.type
        );
        if (exists) get().removeFromWatchlist(input.tmdb_id, input.type);
        else get().addToWatchlist(input);
      },
    }),
    {
      name: "truestream-library",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        history: state.history,
        watchlist: state.watchlist,
        recent: state.recent,
      }),
    }
  )
);

export const useIsInWatchlist = (tmdbId: number, type: "movie" | "tv") =>
  useLibraryStore((s) => s.watchlist.some((w) => w.tmdb_id === tmdbId && w.type === type));

export const useProgress = (tmdbId: number, season: number | null, episode: number | null) =>
  useLibraryStore((s) => s.history.find((h) => sameEntry(h, tmdbId, season, episode)));
