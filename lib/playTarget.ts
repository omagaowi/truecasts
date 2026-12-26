import { useEffect, useState } from "react";
import { useLibraryStore } from "./libraryStore";
import { getEpisodeTitle, getFirstEpisode, getNeighbors } from "./episodes";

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
      .then((t) => {
        if (!cancelled) setTarget(t);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tmdbId, latestKey]);

  return target;
}
