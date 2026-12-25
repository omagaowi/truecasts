import { create } from "zustand";
import { TorrentResult } from "./api";

const TTL_MS = 10 * 60 * 1000;

interface CacheEntry {
  expires: number;
  torrents: TorrentResult[];
}

interface TorrentCacheState {
  entries: Record<string, CacheEntry>;
  get: (key: string) => TorrentResult[] | null;
  set: (key: string, torrents: TorrentResult[]) => void;
}

export const torrentCacheKey = (tmdbId: number, season?: number, episode?: number) =>
  season && episode ? `tv:${tmdbId}:${season}:${episode}` : `movie:${tmdbId}`;

export const useTorrentCache = create<TorrentCacheState>((set, get) => ({
  entries: {},
  get: (key) => {
    const entry = get().entries[key];
    return entry && entry.expires > Date.now() ? entry.torrents : null;
  },
  set: (key, torrents) =>
    set((state) => ({
      entries: { ...state.entries, [key]: { expires: Date.now() + TTL_MS, torrents } },
    })),
}));
