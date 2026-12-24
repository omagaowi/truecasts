import { useState, useCallback } from "react";
import { addTorrent, selectFile, getStreamUrl, VideoFile } from "./api";

export interface StreamState {
  status: "idle" | "loading" | "ready" | "error";
  message: string;
  streamUrl: string | null;
  infoHash: string | null;
  fileName: string | null;
  fileSize: string | null;
}

const initialState: StreamState = {
  status: "idle",
  message: "",
  streamUrl: null,
  infoHash: null,
  fileName: null,
  fileSize: null,
};

export function useStream() {
  const [state, setState] = useState<StreamState>(initialState);

  const startStream = useCallback(async (magnet: string) => {
    console.log("[useStream] Starting stream with magnet:", magnet.substring(0, 60) + "...");
    setState({
      ...initialState,
      status: "loading",
      message: "Connecting to peers...",
    });

    try {
      // Step 1: Add torrent and get file list
      console.log("[useStream] Step 1: Adding torrent...");
      setState((s) => ({ ...s, message: "Fetching torrent metadata..." }));
      const torrent = await addTorrent(magnet);
      console.log("[useStream] Torrent added:", torrent.name, "Video files:", torrent.videoFiles.length);

      if (torrent.videoFiles.length === 0) {
        throw new Error("No video files found in torrent");
      }

      setState((s) => ({
        ...s,
        infoHash: torrent.infoHash,
        message: `Found ${torrent.videoFiles.length} video file(s)...`,
      }));

      // Step 2: Auto-select the largest video file (usually the main video)
      const largestFile = torrent.videoFiles.reduce<VideoFile | null>(
        (largest, file) =>
          !largest || file.size > largest.size ? file : largest,
        null
      );

      if (!largestFile) {
        throw new Error("Could not determine video file");
      }

      setState((s) => ({
        ...s,
        fileName: largestFile.name,
        fileSize: largestFile.sizeFormatted,
        message: `Selecting: ${largestFile.name}`,
      }));

      // Step 3: Select the file to start downloading
      await selectFile(torrent.infoHash, largestFile.index);

      // Step 4: Get stream URL
      const streamUrl = getStreamUrl(torrent.infoHash, largestFile.index);
      console.log("[useStream] Step 4: Stream URL ready:", streamUrl);

      setState({
        status: "ready",
        message: "Stream ready",
        streamUrl,
        infoHash: torrent.infoHash,
        fileName: largestFile.name,
        fileSize: largestFile.sizeFormatted,
      });

      return streamUrl;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start stream";
      console.error("[useStream] Error:", message, err);
      setState({
        ...initialState,
        status: "error",
        message,
      });
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  return {
    ...state,
    startStream,
    reset,
    isLoading: state.status === "loading",
    isReady: state.status === "ready",
    isError: state.status === "error",
  };
}
