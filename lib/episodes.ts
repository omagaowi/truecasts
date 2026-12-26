import { addTorrent, fetchSeason, fetchTV, selectFile, VideoFile } from "./api";
import { TorrentOption } from "./qualitySheet";
import { loadSources, rankEfficientSources } from "./sources";
import { matchesEpisode } from "./useStream";

export interface EpisodeRef {
  season: number;
  episode: number;
}

export interface PreparedEpisode {
  option: TorrentOption;
  episodeTitle?: string;
}

interface SeasonInfo {
  season: number;
  count: number;
}

const seasonsCache = new Map<number, Promise<SeasonInfo[]>>();
const episodeNamesCache = new Map<string, Promise<Map<number, string>>>();
const prepared = new Map<string, Promise<PreparedEpisode>>();

// How many top-ranked sources to load before settling for the best one
const EPISODE_CHECK_CANDIDATES = 3;

const episodeKey = (tmdbId: number, { season, episode }: EpisodeRef) =>
  `${tmdbId}:${season}:${episode}`;

function getSeasons(tmdbId: number): Promise<SeasonInfo[]> {
  let pending = seasonsCache.get(tmdbId);
  if (!pending) {
    pending = fetchTV(tmdbId).then((tv) =>
      tv.seasons
        // Season 0 is "Specials"
        .filter((s) => s.season_number > 0 && s.episode_count > 0)
        .map((s) => ({ season: s.season_number, count: s.episode_count }))
        .sort((a, b) => a.season - b.season)
    );
    pending.catch(() => seasonsCache.delete(tmdbId));
    seasonsCache.set(tmdbId, pending);
  }
  return pending;
}

export async function getNeighbors(
  tmdbId: number,
  current: EpisodeRef
): Promise<{ prev: EpisodeRef | null; next: EpisodeRef | null }> {
  const seasons = await getSeasons(tmdbId);
  const index = seasons.findIndex((s) => s.season === current.season);
  if (index === -1) return { prev: null, next: null };
  const here = seasons[index];

  const prev =
    current.episode > 1
      ? { season: current.season, episode: current.episode - 1 }
      : index > 0
        ? { season: seasons[index - 1].season, episode: seasons[index - 1].count }
        : null;
  const next =
    current.episode < here.count
      ? { season: current.season, episode: current.episode + 1 }
      : index < seasons.length - 1
        ? { season: seasons[index + 1].season, episode: 1 }
        : null;
  return { prev, next };
}

export async function getEpisodeTitle(tmdbId: number, ref: EpisodeRef): Promise<string | undefined> {
  const key = `${tmdbId}:${ref.season}`;
  let pending = episodeNamesCache.get(key);
  if (!pending) {
    pending = fetchSeason(tmdbId, ref.season).then(
      (s) => new Map(s.episodes.map((e) => [e.episode_number, e.name]))
    );
    pending.catch(() => episodeNamesCache.delete(key));
    episodeNamesCache.set(key, pending);
  }
  try {
    return (await pending).get(ref.episode) || undefined;
  } catch {
    return undefined;
  }
}

function pickEpisodeFile(files: VideoFile[], ref: EpisodeRef): VideoFile | null {
  const matching = files.filter((f) => matchesEpisode(f.name, ref));
  const pool = matching.length > 0 ? matching : files;
  return pool.reduce<VideoFile | null>((a, f) => (!a || f.size > a.size ? f : a), null);
}

// Picks a source, loads its metadata and starts downloading the episode's first part on the server
export function prepareEpisode(
  tmdbId: number,
  ref: EpisodeRef,
  floor: number
): Promise<PreparedEpisode> {
  const key = episodeKey(tmdbId, ref);
  const existing = prepared.get(key);
  if (existing) return existing;

  const task = (async () => {
    const [torrents, episodeTitle] = await Promise.all([
      loadSources({ type: "episode", tmdbId, season: ref.season, episode: ref.episode }),
      getEpisodeTitle(tmdbId, ref),
    ]);
    const ranked = rankEfficientSources(torrents, floor);
    if (ranked.length === 0) throw new Error("No sources found for the next episode.");

    // Skip sources that don't actually contain this episode; any codec plays (VLC handles the rest)
    for (const option of ranked.slice(0, EPISODE_CHECK_CANDIDATES)) {
      try {
        const torrent = await addTorrent(option.magnet);
        const file = pickEpisodeFile(torrent.videoFiles, ref);
        const hasEpisode =
          !!file && (torrent.videoFiles.length === 1 || matchesEpisode(file.name, ref));
        if (!file || !hasEpisode) continue;
        // Starts fetching the episode's first part so playback begins quickly
        await selectFile(torrent.infoHash, file.index);
        return { option, episodeTitle };
      } catch {
        // Try the next candidate
      }
    }
    return { option: ranked[0], episodeTitle };
  })();

  task.catch(() => prepared.delete(key));
  prepared.set(key, task);
  return task;
}

export async function getFirstEpisode(tmdbId: number): Promise<EpisodeRef | null> {
  const seasons = await getSeasons(tmdbId);
  return seasons.length > 0 ? { season: seasons[0].season, episode: 1 } : null;
}
