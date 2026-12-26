import { createRef } from "react";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { DownloadItem, downloadId, useDownloadsStore } from "./downloadsStore";
import { openQualitySheet, QualitySheetParams } from "./qualitySheet";

export const playChoiceSheetRef = createRef<BottomSheetModal>();

let pendingChoice: { params: QualitySheetParams; download: DownloadItem } | null = null;

export const getPendingChoice = () => pendingChoice;

// Downloaded titles ask whether to play the file or stream; everything else goes to the quality sheet
export function requestPlay(params: QualitySheetParams) {
  const id = downloadId(
    params.tmdbId,
    params.type === "episode" ? params.season ?? null : null,
    params.type === "episode" ? params.episode ?? null : null
  );
  const download = useDownloadsStore.getState().items.find((d) => d.id === id);
  if (download?.status === "completed" && download.file_uri) {
    pendingChoice = { params, download };
    playChoiceSheetRef.current?.present();
    return;
  }
  openQualitySheet(params);
}
