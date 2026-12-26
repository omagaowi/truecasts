import { createRef } from "react";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { DownloadItem, downloadId, useDownloadsStore } from "./downloadsStore";
import { openQualitySheet, QualitySheetParams } from "./qualitySheet";
import { useLibraryStore } from "./libraryStore";
import { EPISODE_RESUME_THRESHOLD, MOVIE_RESUME_THRESHOLD } from "./playTarget";
import { startLocalPlayback } from "~/components/StreamManager";

export const playChoiceSheetRef = createRef<BottomSheetModal>();

let pendingChoice: { params: QualitySheetParams; download: DownloadItem } | null = null;

export const getPendingChoice = () => pendingChoice;

// Episode taps don't carry a resume point, so fall back to the saved history position
function savedResumePoint(tmdbId: number, season: number | null, episode: number | null) {
  const entry = useLibraryStore
    .getState()
    .history.find((h) => h.tmdb_id === tmdbId && h.season === season && h.episode === episode);
  if (!entry || entry.duration <= 0) return undefined;
  const threshold = season === null ? MOVIE_RESUME_THRESHOLD : EPISODE_RESUME_THRESHOLD;
  return entry.watch_timestamp / entry.duration < threshold ? entry.watch_timestamp : undefined;
}

export function playDownloadedItem(
  params: QualitySheetParams,
  download: DownloadItem,
  fromDownloads = false
) {
  if (!download.file_uri) return;
  const isEpisode = params.type === "episode";
  const season = isEpisode ? params.season ?? null : null;
  const episode = isEpisode ? params.episode ?? null : null;
  startLocalPlayback(
    download.file_uri,
    isEpisode ? `${params.title} S${season}E${episode}` : params.title,
    {
      tmdb_id: params.tmdbId,
      title: params.title,
      poster: params.poster,
      season,
      episode,
      episodeTitle: params.episodeTitle ?? download.episode_title ?? undefined,
      resumeFrom: params.resumeFrom ?? savedResumePoint(params.tmdbId, season, episode),
      fromDownloads,
    }
  );
}

// From the Downloads screen a downloaded title plays straight away; elsewhere it asks
// whether to play the file or stream. Anything not downloaded goes to the quality sheet.
export function requestPlay(params: QualitySheetParams, options: { fromDownloads?: boolean } = {}) {
  const id = downloadId(
    params.tmdbId,
    params.type === "episode" ? params.season ?? null : null,
    params.type === "episode" ? params.episode ?? null : null
  );
  const download = useDownloadsStore.getState().items.find((d) => d.id === id);
  if (download?.status === "completed" && download.file_uri) {
    if (options.fromDownloads) {
      playDownloadedItem(params, download, true);
      return;
    }
    pendingChoice = { params, download };
    playChoiceSheetRef.current?.present();
    return;
  }
  openQualitySheet(params);
}
