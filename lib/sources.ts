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

// Video the phone's own player can't be trusted with (fails or shows a black screen)
const RISKY_VIDEO = /x265|hevc|h\.?265|10.?bit|\bav1\b/i;
// Audio the phone's own player plays silently
const RISKY_AUDIO = /\bddp|e-?ac-?3|\bac-?3\b|\bdts|truehd|atmos/i;

const inFlight = new Map<string, Promise<TorrentResult[]>>();

function sizeInGB(size: string): number | null {
  const m = size.match(/([\d.]+)\s*(GB|MB)/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2].toUpperCase() === "GB" ? n : n / 1024;
}

// Above roughly 4 Mbps the torrent struggles to keep ahead of playback (e.g. a 3.3 GB episode).
// Sizes stand in for bitrate: ~2 GB for a 45–60 min episode, ~5 GB for a 2–2.5 h movie.
const HEAVY_GB = { episode: 2, movie: 5 };

export type SourceKind = "movie" | "episode";

export function isHeavy(option: TorrentOption, kind: SourceKind): boolean {
  const gb = sizeInGB(option.size);
  return gb !== null && gb > HEAVY_GB[kind];
}

export function videoNeedsVlc(fileName: string): boolean {
  return RISKY_VIDEO.test(fileName);
}

export function audioLooksUnsupported(fileName: string): boolean {
  return RISKY_AUDIO.test(fileName);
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
  const best = ranked[0];
  if (best) await addTorrent(best.magnet);
}

const GREEN_SEEDERS = 100;
const DEFAULT_FLOOR = 720;

export function resolutionOf(text: string): number | null {
  const t = text.toLowerCase();
  if (/2160p|\b4k\b|uhd/.test(t)) return 2160;
  const m = t.match(/\b(1080|720|576|480|360|240)p\b/);
  return m ? Number(m[1]) : null;
}

// Default floor is 720p; if the current source is already lower, that becomes the floor
export function resolutionFloor(currentResolution: number | null): number {
  return currentResolution !== null && currentResolution < DEFAULT_FLOOR
    ? currentResolution
    : DEFAULT_FLOOR;
}

// Prefers green, light sources at the lowest resolution at or above the floor, then the smallest file.
// Codec support doesn't matter: sources the phone can't decode play in VLC.
export function pickEfficientSource(
  torrents: TorrentResult[],
  floor: number,
  kind: SourceKind = "episode"
): TorrentOption | null {
  return rankEfficientSources(torrents, floor, kind)[0] ?? null;
}

export function rankEfficientSources(
  torrents: TorrentResult[],
  floor: number,
  kind: SourceKind = "episode"
): TorrentOption[] {
  const options = torrents.map(toOption);

  const score = (o: TorrentOption) => {
    const res = resolutionOf(`${o.title} ${o.quality}`);
    const tier = o.seeders >= GREEN_SEEDERS ? 0 : 1;
    const belowFloor = res !== null && res < floor ? 1 : 0;
    return {
      tier,
      belowFloor,
      // Heavy sources only win when nothing lighter is alive and at or above the floor
      heavy: isHeavy(o, kind) ? 1 : 0,
      dead: o.seeders < MIN_SEEDERS ? 1 : 0,
      unknownRes: res === null ? 1 : 0,
      res: res ?? Number.MAX_SAFE_INTEGER,
      size: sizeInGB(o.size) ?? Number.MAX_SAFE_INTEGER,
      seeders: o.seeders,
    };
  };

  return options
    .map((o) => ({ o, s: score(o) }))
    .sort(
      (a, b) =>
        a.s.dead - b.s.dead ||
        a.s.belowFloor - b.s.belowFloor ||
        a.s.heavy - b.s.heavy ||
        a.s.tier - b.s.tier ||
        a.s.unknownRes - b.s.unknownRes ||
        a.s.res - b.s.res ||
        a.s.size - b.s.size ||
        b.s.seeders - a.s.seeders
    )
    .map((x) => x.o);
}
