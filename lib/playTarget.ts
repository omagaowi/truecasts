import { useEffect, useState } from "react";
import { useLibraryStore } from "./libraryStore";
import { getEpisodeTitle, getFirstEpisode, getNeighbors } from "./episodes";
import { DownloadItem, downloadedNeighbors, useDownloadsStore } from "./downloadsStore";

// Offline fallback: pick from downloaded episodes when the season list can't be fetched
function downloadedTarget(
  tmdbId: number,
  latest: { season: number | null; episode: number | null; watch_timestamp: number; duration: number; episode_title: string | null } | undefined
): PlayTarget | null {
  const done = useDownloadsStore
    .getState()
    .items.filter((d) => d.tmdb_id === tmdbId && d.status === "completed" && d.season !== null && d.episode !== null)
    .sort((a, b) => a.season! - b.season! || a.episode! - b.episode!);
  if (done.length === 0) return null;
  const asTarget = (d: DownloadItem): PlayTarget => ({
    season: d.season!,
    episode: d.episode!,
    episodeTitle: d.episode_title ?? undefined,
    resume: false,
  });

  if (latest && latest.season !== null && latest.episode !== null) {
    const fraction = watchedFraction(latest.watch_timestamp, latest.duration);
    const latestDownloaded = done.find((d) => d.season === latest.season && d.episode === latest.episode);
    if (latestDownloaded && fraction < EPISODE_RESUME_THRESHOLD) {
      return {
        ...asTarget(latestDownloaded),
        episodeTitle: latest.episode_title ?? latestDownloaded.episode_title ?? undefined,
        resume: true,
        resumeFrom: latest.watch_timestamp,
        resumeFraction: fraction,
      };
    }
    const { next } = downloadedNeighbors(tmdbId, latest.season, latest.episode);
    if (next) return asTarget(next);
  }
  return asTarget(done[0]);
}

// Below these watched fractions, the Play button offers to continue instead of starting over
export const MOVIE_RESUME_THRESHOLD = 0.96;
export const EPISODE_RESUME_THRESHOLD = 0.9;

export interface PlayTarget {
  season: number;
  episode: number;
  episodeTitle?: string;
  resume: boolean;
  resumeFrom?: number;
  resumeFraction?: number;
}

const watchedFraction = (timestamp: number, duration: number) =>
  duration > 0 ? timestamp / duration : 0;

export function useMovieResume(tmdbId: number) {
  const entry = useLibraryStore((s) =>
    s.history.find((h) => h.tmdb_id === tmdbId && h.season === null)
  );
  if (!entry) return null;
  const fraction = watchedFraction(entry.watch_timestamp, entry.duration);
  return fraction < MOVIE_RESUME_THRESHOLD
    ? { resumeFrom: entry.watch_timestamp, resumeFraction: fraction }
    : null;
}

// Most recent episode in history decides: continue it, play the next one, or start at S1E1
export function useSeriesTarget(tmdbId: number): PlayTarget | null {
  const latest = useLibraryStore((s) =>
    s.history.find((h) => h.tmdb_id === tmdbId && h.season !== null && h.episode !== null)
  );
  const [target, setTarget] = useState<PlayTarget | null>(null);

  const downloadsKey = useDownloadsStore((s) =>
    s.items
      .filter((d) => d.tmdb_id === tmdbId && d.status === "completed")
      .map((d) => d.id)
      .join(",")
  );

  const latestKey = latest
    ? `${latest.season}:${latest.episode}:${Math.floor(watchedFraction(latest.watch_timestamp, latest.duration) * 100)}`
    : "none";

  useEffect(() => {
    let cancelled = false;
    const resolve = async (): Promise<PlayTarget | null> => {
      if (latest && latest.season !== null && latest.episode !== null) {
        const fraction = watchedFraction(latest.watch_timestamp, latest.duration);
        if (fraction < EPISODE_RESUME_THRESHOLD) {
          return {
            season: latest.season,
            episode: latest.episode,
            episodeTitle: latest.episode_title ?? undefined,
            resume: true,
            resumeFrom: latest.watch_timestamp,
            resumeFraction: fraction,
          };
        }
        const { next } = await getNeighbors(tmdbId, {
          season: latest.season,
          episode: latest.episode,
        });
        if (next) {
          return { ...next, episodeTitle: await getEpisodeTitle(tmdbId, next), resume: false };
        }
      }
      const first = await getFirstEpisode(tmdbId);
      return first
        ? { ...first, episodeTitle: await getEpisodeTitle(tmdbId, first), resume: false }
        : null;
    };
    resolve()
      .catch(() => downloadedTarget(tmdbId, latest))
      .then((t) => {
        if (!cancelled) setTarget(t);
      });
    return () => {
      cancelled = true;
    };
  }, [tmdbId, latestKey, downloadsKey]);

  return target;
}
