import { useState, useCallback, useRef } from "react";
import {
  addTorrent,
  selectFile,
  getRangeProgress,
  getAudioInfo,
  getDuration,
  getConvertedStreamUrl,
  getStreamUrl,
  getTorrentStatus,
  VideoFile,
} from "./api";

export interface ConvertedSource {
  baseUrl: string;
  durationMs: number;
}

export interface EpisodeTarget {
  season: number;
  episode: number;
}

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

const PREBUFFER_BYTES = 5 * 1024 * 1024;
const PREBUFFER_TIMEOUT_MS = 120 * 1000;
const POLL_INTERVAL_MS = 1500;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function matchesEpisode(name: string, { season, episode }: EpisodeTarget): boolean {
  const s = String(season).padStart(2, "0");
  const e = String(episode).padStart(2, "0");
  const patterns = [
    new RegExp(`s0?${season}[ ._-]?e0?${episode}(?!\\d)`, "i"),
    new RegExp(`(?<!\\d)${season}x${e}(?!\\d)`, "i"),
    new RegExp(`(?<!\\d)${s}${e}(?!\\d)`),
  ];
  return patterns.some((p) => p.test(name));
}

function pickFile(files: VideoFile[], target?: EpisodeTarget): VideoFile | null {
  const candidates = target ? files.filter((f) => matchesEpisode(f.name, target)) : [];
  const pool = candidates.length > 0 ? candidates : files;
  return pool.reduce<VideoFile | null>(
    (largest, file) => (!largest || file.size > largest.size ? file : largest),
    null
  );
}

export function useStream() {
  const [state, setState] = useState<StreamState>(initialState);
  const cancelled = useRef(false);

  const setMessage = (message: string) => setState((s) => ({ ...s, message }));

  const startStream = useCallback(
    async (magnet: string, target?: EpisodeTarget, resumeFraction = 0) => {
    cancelled.current = false;
    setState({ ...initialState, status: "loading", message: "Fetching torrent metadata..." });

    try {
      const torrent = await addTorrent(magnet);
      if (torrent.videoFiles.length === 0) {
        throw new Error("No video files found in torrent");
      }

      const file = pickFile(torrent.videoFiles, target);
      if (!file) throw new Error("Could not determine video file");
      if (target && !matchesEpisode(file.name, target) && torrent.videoFiles.length > 1) {
        throw new Error(
          `This source doesn't contain S${target.season}E${target.episode}. Try another source.`
        );
      }

      setState((s) => ({
        ...s,
        infoHash: torrent.infoHash,
        fileName: file.name,
        fileSize: file.sizeFormatted,
      }));

      // When resuming, buffer around the resume point instead of the start of the file
      const offset = Math.floor(Math.min(Math.max(resumeFraction, 0), 0.99) * file.size);
      await selectFile(torrent.infoHash, file.index, offset);

      const started = Date.now();
      while (true) {
        if (cancelled.current) throw new Error("Cancelled");
        const [status, range] = await Promise.all([
          getTorrentStatus(torrent.infoHash),
          getRangeProgress(torrent.infoHash, file.index, offset, PREBUFFER_BYTES),
        ]);
        if (range.readyPieces >= range.totalPieces) break;

        if (Date.now() - started > PREBUFFER_TIMEOUT_MS) {
          throw new Error(
            status.peers === 0
              ? "No peers found for this source. Try another one."
              : "This source is too slow. Try another one."
          );
        }

        const pct = Math.floor((range.readyPieces / range.totalPieces) * 100);
        setMessage(
          `Buffering ${pct}% • ${status.peers} peer${status.peers === 1 ? "" : "s"} • ${status.downloadSpeed} KB/s`
        );
        await sleep(POLL_INTERVAL_MS);
      }

      // Audio phones can't decode (e.g. Dolby Digital Plus) is converted to AAC on the server;
      // if that isn't available, warn instead of playing silently
      let audioWarning: string | null = null;
      let converted: ConvertedSource | null = null;
      try {
        const audio = await getAudioInfo(torrent.infoHash, file.index);
        if (!audio.supported) {
          setMessage("Preparing audio for this phone…");
          try {
            const { duration } = await getDuration(torrent.infoHash, file.index);
            converted = {
              baseUrl: getConvertedStreamUrl(torrent.infoHash, file.index),
              durationMs: duration * 1000,
            };
          } catch {
            audioWarning = audio.labels.join(", ") || "this audio format";
          }
        }
      } catch {
        // Probe failures shouldn't block playback
      }

      const streamUrl = getStreamUrl(torrent.infoHash, file.index);
      setState({
        status: "ready",
        message: "Stream ready",
        streamUrl,
        infoHash: torrent.infoHash,
        fileName: file.name,
        fileSize: file.sizeFormatted,
      });
      return { streamUrl, audioWarning, converted };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start stream";
      setState({ ...initialState, status: "error", message });
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    cancelled.current = true;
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
