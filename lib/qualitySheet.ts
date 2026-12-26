import { createRef } from "react";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import type { DownloadDetails } from "./downloadsStore";

export interface TorrentOption {
  id: string;
  title: string;
  quality: string;
  source: string;
  size: string;
  seeders: number;
  magnet: string;
}

export interface QualitySheetParams {
  title: string;
  type: "movie" | "episode";
  tmdbId: number;
  poster: string | null;
  season?: number;
  episode?: number;
  resumeFrom?: number;
  resumeFraction?: number;
  episodeTitle?: string;
  // "download" queues the picked source instead of playing it
  mode?: "play" | "download";
  downloadDetails?: DownloadDetails;
}

export const qualitySheetRef = createRef<BottomSheetModal>();

let currentParams: QualitySheetParams | null = null;
let onSelectCallback: ((option: TorrentOption) => void) | null = null;

export const openQualitySheet = (
  params: QualitySheetParams,
  onSelect?: (option: TorrentOption) => void
) => {
  currentParams = params;
  onSelectCallback = onSelect ?? null;
  qualitySheetRef.current?.present();
};

export const closeQualitySheet = () => {
  qualitySheetRef.current?.dismiss();
};

export const getQualitySheetParams = () => currentParams;

export const handleQualitySelect = (option: TorrentOption) => {
  onSelectCallback?.(option);
  closeQualitySheet();
};
