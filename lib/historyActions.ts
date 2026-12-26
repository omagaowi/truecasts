import { HistoryItem } from "./libraryStore";
import { requestPlay } from "./playback";

export const historyDetailsPath = (item: HistoryItem) =>
  item.season === null ? `/movie/${item.tmdb_id}` : `/series/${item.tmdb_id}`;

export function playFromHistory(item: HistoryItem, fromStart = false) {
  requestPlay({
    title: item.title,
    type: item.season === null ? "movie" : "episode",
    tmdbId: item.tmdb_id,
    poster: item.poster,
    season: item.season ?? undefined,
    episode: item.episode ?? undefined,
    episodeTitle: item.episode_title ?? undefined,
    resumeFrom: fromStart ? 0 : item.watch_timestamp,
    resumeFraction:
      fromStart || item.duration <= 0 ? 0 : item.watch_timestamp / item.duration,
  });
}
