import { useState, useCallback, useEffect, useRef } from "react";
import { ToastAndroid } from "react-native";
import * as ScreenOrientation from "expo-screen-orientation";
import { useStream, EpisodeTarget, ConvertedSource, loadConvertedSource } from "~/lib/useStream";
import { openQualitySheet, TorrentOption } from "~/lib/qualitySheet";
import { audioLooksUnsupported, resolutionFloor, resolutionOf, videoNeedsVlc } from "~/lib/sources";
import { EpisodeRef, getNeighbors, prepareEpisode } from "~/lib/episodes";
import {
  DownloadItem,
  downloadedNeighbors,
  downloadId,
  useDownloadsStore,
} from "~/lib/downloadsStore";
import { isApiReachable } from "~/lib/connectivity";
import { addTorrent, getTorrentStatus, selectFile } from "~/lib/api";
import StreamLoader from "./StreamLoader";
import VideoPlayer, { PlaybackMedia } from "./VideoPlayer";

interface StreamManagerProps {
  onStreamStart?: () => void;
  onStreamEnd?: () => void;
}

type StartStream = (
  option: TorrentOption,
  title: string,
  target?: EpisodeTarget,
  media?: PlaybackMedia
) => void;

let streamManagerCallback: StartStream | null = null;

export const startStreamFromQuality: StartStream = (option, title, target, media) => {
  streamManagerCallback?.(option, title, target, media);
};

type StartLocal = (fileUri: string, title: string, media: PlaybackMedia) => void;
let localPlaybackCallback: StartLocal | null = null;

// Plays a downloaded file directly, with no torrent or server involved
export const startLocalPlayback: StartLocal = (fileUri, title, media) => {
  localPlaybackCallback?.(fileUri, title, media);
};

type Engine = "native" | "vlc";

// Downloads play in VLC unless the phone's own player is known to handle both audio and video
function localEngine(fileUri: string): Engine {
  const item: DownloadItem | undefined = useDownloadsStore
    .getState()
    .items.find((d) => d.file_uri === fileUri);
  const name = item?.file_name ?? fileUri;
  return item?.audio_supported === true && !videoNeedsVlc(name) ? "native" : "vlc";
}

const StreamManager = ({ onStreamStart, onStreamEnd }: StreamManagerProps) => {
  const stream = useStream();
  const [title, setTitle] = useState<string>("");
  const [currentOption, setCurrentOption] = useState<TorrentOption | null>(null);
  const [currentTarget, setCurrentTarget] = useState<EpisodeTarget | undefined>();
  const [media, setMedia] = useState<PlaybackMedia | undefined>();
  const [showLoader, setShowLoader] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [neighbors, setNeighbors] = useState<{ prev: EpisodeRef | null; next: EpisodeRef | null }>({
    prev: null,
    next: null,
  });
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  // VLC for codecs the phone can't decode; converted audio is the fallback if VLC fails
  const [engine, setEngine] = useState<Engine>("native");
  const [converted, setConverted] = useState<ConvertedSource | null>(null);
  const streamInfo = useRef<{ infoHash: string; fileIndex: number; audioSupported: boolean | null } | null>(
    null
  );
  const lastEpisodeRequest = useRef<EpisodeRef | null>(null);

  const handleStartStream = useCallback(
    async (
      option: TorrentOption,
      displayTitle: string,
      target?: EpisodeTarget,
      nextMedia?: PlaybackMedia
    ) => {
      setLocalUrl(null);
      setTitle(displayTitle);
      setCurrentOption(option);
      setCurrentTarget(target);
      setMedia(nextMedia);
      setEpisodeError(null);
      setConverted(null);
      streamInfo.current = null;
      setShowLoader(true);
      setShowPlayer(false);
      onStreamStart?.();

      try {
        const result = await stream.startStream(option.magnet, target, nextMedia?.resumeFraction);
        streamInfo.current = {
          infoHash: result.infoHash,
          fileIndex: result.fileIndex,
          audioSupported: result.audioSupported,
        };
        // Unknown audio (probe failed) falls back to the release name, so EAC3 etc. isn't played silently
        const audioUnsupported =
          result.audioSupported === false ||
          (result.audioSupported === null && audioLooksUnsupported(result.fileName));
        setEngine(audioUnsupported || videoNeedsVlc(result.fileName) ? "vlc" : "native");
        setShowLoader(false);
        setShowPlayer(true);
      } catch {
        // Error state is handled by useStream
      }
    },
    [stream, onStreamStart]
  );

  streamManagerCallback = handleStartStream;

  const handleLocalPlayback = useCallback<StartLocal>(
    (fileUri, displayTitle, nextMedia) => {
      stream.reset();
      setEpisodeError(null);
      setShowLoader(false);
      setCurrentOption(null);
      setTitle(displayTitle);
      setMedia(nextMedia);
      setConverted(null);
      streamInfo.current = null;
      setEngine(localEngine(fileUri));
      setLocalUrl(fileUri);
      setShowPlayer(true);
      onStreamStart?.();
    },
    [stream, onStreamStart]
  );
  localPlaybackCallback = handleLocalPlayback;

  // Landscape from the moment the player first opens until the user leaves, so switching
  // episodes (player -> loader -> player) doesn't flip back to portrait in between
  useEffect(() => {
    if (showPlayer) ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
  }, [showPlayer]);

  const isEpisode = media?.season != null && media?.episode != null;

  useEffect(() => {
    setNeighbors({ prev: null, next: null });
    if (!media || media.season == null || media.episode == null || media.fromDownloads) return;
    let cancelled = false;
    getNeighbors(media.tmdb_id, { season: media.season, episode: media.episode })
      .then((n) => {
        if (!cancelled) setNeighbors(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [media?.tmdb_id, media?.season, media?.episode]);

  const floor = resolutionFloor(
    currentOption ? resolutionOf(`${currentOption.title} ${currentOption.quality}`) : null
  );

  const prepareNext = useCallback(() => {
    if (!media || !neighbors.next || media.fromDownloads) return;
    const nextDownload = useDownloadsStore
      .getState()
      .items.find((d) => d.id === downloadId(media.tmdb_id, neighbors.next!.season, neighbors.next!.episode));
    if (nextDownload?.status === "completed") return;
    prepareEpisode(media.tmdb_id, neighbors.next, floor).catch(() => {});
  }, [media, neighbors.next, floor]);

  const playEpisode = useCallback(
    async (ref: EpisodeRef) => {
      if (!media) return;
      lastEpisodeRequest.current = ref;
      const displayTitle = `${media.title} S${ref.season}E${ref.episode}`;

      // Prev/Next uses the downloaded copy when there is one
      const downloaded = useDownloadsStore
        .getState()
        .items.find((d) => d.id === downloadId(media.tmdb_id, ref.season, ref.episode));
      if (downloaded?.status === "completed" && downloaded.file_uri) {
        handleLocalPlayback(downloaded.file_uri, displayTitle, {
          tmdb_id: media.tmdb_id,
          title: media.title,
          poster: media.poster,
          season: ref.season,
          episode: ref.episode,
          episodeTitle: downloaded.episode_title ?? undefined,
          fromDownloads: media.fromDownloads,
        });
        return;
      }

      setTitle(displayTitle);
      setEpisodeError(null);
      stream.reset();
      setShowPlayer(false);
      setShowLoader(true);

      try {
        const { option, episodeTitle } = await prepareEpisode(media.tmdb_id, ref, floor);
        await handleStartStream(option, displayTitle, ref, {
          tmdb_id: media.tmdb_id,
          title: media.title,
          poster: media.poster,
          season: ref.season,
          episode: ref.episode,
          episodeTitle,
        });
      } catch (err) {
        setEpisodeError(err instanceof Error ? err.message : "Couldn't load that episode.");
      }
    },
    [media, floor, stream, handleStartStream, handleLocalPlayback]
  );

  // Re-render when downloads change so downloaded Prev/Next stay current
  useDownloadsStore((s) => s.items);
  const downloaded =
    media && media.season != null && media.episode != null
      ? downloadedNeighbors(media.tmdb_id, media.season, media.episode)
      : { prev: null, next: null };
  const toRef = (d: { season: number | null; episode: number | null } | null): EpisodeRef | null =>
    d && d.season !== null && d.episode !== null ? { season: d.season, episode: d.episode } : null;

  // From Downloads: always the nearest downloaded episode. Elsewhere: the real neighbour when
  // the API is reachable (streamed if not downloaded), the nearest downloaded one when offline.
  const goToEpisode = useCallback(
    async (direction: "prev" | "next") => {
      if (!media) return;
      const downloadedRef = toRef(downloaded[direction]);
      if (media.fromDownloads) {
        if (downloadedRef) playEpisode(downloadedRef);
        return;
      }
      if (await isApiReachable()) {
        const ref = neighbors[direction] ?? downloadedRef;
        if (ref) playEpisode(ref);
        return;
      }
      if (downloadedRef) {
        playEpisode(downloadedRef);
      } else {
        ToastAndroid.show(
          `You're offline and no ${direction === "next" ? "later" : "earlier"} episode is downloaded`,
          ToastAndroid.LONG
        );
      }
    },
    [media, downloaded.prev, downloaded.next, neighbors, playEpisode]
  );

  // VLC couldn't play this stream: if the problem is audio the phone can't decode, switch to the
  // phone's player with the audio converted on the server, continuing from the same position
  const handleVlcFailed = useCallback(
    (positionMs: number) => {
      const info = streamInfo.current;
      if (localUrl || !info || info.audioSupported !== false || converted) return false;
      loadConvertedSource(info.infoHash, info.fileIndex)
        .then((source) => {
          setMedia((m) => (m ? { ...m, resumeFrom: positionMs } : m));
          setConverted(source);
          setEngine("native");
        })
        .catch(() => {
          // Last resort: picture without sound beats an error; say so
          ToastAndroid.show("Couldn't play this source's audio. Try another source for sound.", ToastAndroid.LONG);
          setEngine("native");
        });
      return true;
    },
    [localUrl, converted]
  );

  // Brings a lost torrent back on the server (restart, deploy or idle cleanup) and re-selects
  // the playing file around the current position
  const reconnect = useCallback(
    async (fraction: number) => {
      if (!currentOption || !stream.streamUrl) return;
      const fileIndex = parseInt(stream.streamUrl.split("/").pop() ?? "", 10);
      const torrent = await addTorrent(currentOption.magnet);
      const file = torrent.videoFiles.find((f) => f.index === fileIndex);
      if (!file) return;
      const offset = Math.floor(Math.min(Math.max(fraction, 0), 0.99) * file.size);
      await selectFile(torrent.infoHash, fileIndex, offset);
    },
    [currentOption, stream.streamUrl]
  );

  // A paused player makes no requests; ping so the server doesn't drop the torrent as idle
  useEffect(() => {
    if (!showPlayer || localUrl || !stream.infoHash) return;
    const hash = stream.infoHash;
    const timer = setInterval(() => {
      getTorrentStatus(hash).catch(() => {});
    }, 2 * 60 * 1000);
    return () => clearInterval(timer);
  }, [showPlayer, localUrl, stream.infoHash]);

  const handleClose = useCallback(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    setShowLoader(false);
    setShowPlayer(false);
    setEpisodeError(null);
    setConverted(null);
    stream.reset();
    setCurrentOption(null);
    setLocalUrl(null);
    onStreamEnd?.();
  }, [stream, onStreamEnd]);

  const handleRetry = useCallback(() => {
    if (episodeError && lastEpisodeRequest.current) {
      playEpisode(lastEpisodeRequest.current);
      return;
    }
    if (currentOption) {
      stream.reset();
      handleStartStream(currentOption, title, currentTarget, media);
    }
  }, [episodeError, playEpisode, currentOption, currentTarget, media, title, stream, handleStartStream]);

  const isError = stream.isError || !!episodeError;

  return (
    <>
      <StreamLoader
        visible={showLoader}
        message={episodeError ?? (stream.message || "Finding the best source...")}
        title={title}
        isError={isError}
        onClose={handleClose}
        onRetry={isError ? handleRetry : undefined}
      />
      <VideoPlayer
        visible={showPlayer}
        streamUrl={localUrl ?? stream.streamUrl}
        converted={localUrl ? null : converted}
        engine={engine}
        onVlcFailed={handleVlcFailed}
        title={title}
        media={media}
        hasPrev={
          isEpisode && (media?.fromDownloads ? !!downloaded.prev : !!(neighbors.prev || downloaded.prev))
        }
        hasNext={
          isEpisode && (media?.fromDownloads ? !!downloaded.next : !!(neighbors.next || downloaded.next))
        }
        onPrev={() => goToEpisode("prev")}
        onNext={() => goToEpisode("next")}
        onNearEnd={prepareNext}
        onReconnect={localUrl ? undefined : reconnect}
        onClose={handleClose}
      />
    </>
  );
};

export default StreamManager;
