import { addTorrent, fetchMovieTorrents, fetchTVTorrents, TorrentResult } from "./api";
import { TorrentOption } from "./qualitySheet";
import { torrentCacheKey, useTorrentCache } from "./torrentCache";

export interface SourceQuery {
  type: "movie" | "episode";
  tmdbId: number;
  season?: number;
  episode?: number;
}

const MIN_SEEDERS = 5;
const MAX_SIZE_GB = 10;

// Phones often can't decode these video codecs or surround audio formats
const RISKY_FORMAT = /x265|hevc|h\.?265|10.?bit|\bav1\b|\bddp?\s?5\.1|e?ac-?3|\bdts|atmos|\.mkv\b/i;

const inFlight = new Map<string, Promise<TorrentResult[]>>();

function sizeInGB(size: string): number | null {
  const m = size.match(/([\d.]+)\s*(GB|MB)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2].toUpperCase() === "GB" ? n : n / 1024;
}

export function mayNotPlay(option: TorrentOption): boolean {
  return RISKY_FORMAT.test(`${option.title} ${option.quality}`);
}

function toOption(torrent: TorrentResult, index: number): TorrentOption {
  const hash = torrent.magnet.match(/btih:([a-fA-F0-9]{40})/i)?.[1] || `${index}`;
  return {
    id: hash,
    title: torrent.title,
    quality: torrent.quality,
    source: torrent.source,
    size: torrent.size,
    seeders: torrent.seeds,
    magnet: torrent.magnet,
  };
}

export function rankSources(torrents: TorrentResult[]): TorrentOption[] {
  return torrents
    .map(toOption)
    .filter((o) => o.seeders >= MIN_SEEDERS)
    .filter((o) => {
      const gb = sizeInGB(o.size);
      return gb === null || gb <= MAX_SIZE_GB;
    })
    .sort((a, b) => b.seeders - a.seeders);
}

// Cached, and concurrent callers share one request
export function loadSources(query: SourceQuery): Promise<TorrentResult[]> {
  const key = torrentCacheKey(query.tmdbId, query.season, query.episode);
  const cached = useTorrentCache.getState().get(key);
  if (cached) return Promise.resolve(cached);

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = (async () => {
    const response =
      query.type === "episode" && query.season && query.episode
        ? await fetchTVTorrents(query.tmdbId, query.season, query.episode)
        : await fetchMovieTorrents(query.tmdbId);
    if (response.torrents.length > 0) useTorrentCache.getState().set(key, response.torrents);
    return response.torrents;
  })().finally(() => inFlight.delete(key));

  inFlight.set(key, request);
  return request;
}

// Loads the source list, then starts metadata for the best source that should play
export async function prefetchBestSource(query: SourceQuery): Promise<void> {
  const ranked = rankSources(await loadSources(query));
  const best = ranked.find((o) => !mayNotPlay(o));
  if (best) await addTorrent(best.magnet);
}
