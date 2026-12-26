import { useState, useCallback, useEffect, useRef } from "react";
import * as ScreenOrientation from "expo-screen-orientation";
import { useStream, EpisodeTarget } from "~/lib/useStream";
import { TorrentOption } from "~/lib/qualitySheet";
import { resolutionFloor, resolutionOf } from "~/lib/sources";
import { EpisodeRef, getNeighbors, prepareEpisode } from "~/lib/episodes";
import { downloadId, useDownloadsStore } from "~/lib/downloadsStore";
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
      setShowLoader(true);
      setShowPlayer(false);
      onStreamStart?.();

      try {
        await stream.startStream(option.magnet, target, nextMedia?.resumeFraction);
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
    if (!media || media.season == null || media.episode == null) return;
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
    if (!media || !neighbors.next) return;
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

  const handleClose = useCallback(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    setShowLoader(false);
    setShowPlayer(false);
    setEpisodeError(null);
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
        title={title}
        media={media}
        hasPrev={isEpisode && !!neighbors.prev}
        hasNext={isEpisode && !!neighbors.next}
        onPrev={() => neighbors.prev && playEpisode(neighbors.prev)}
        onNext={() => neighbors.next && playEpisode(neighbors.next)}
        onNearEnd={prepareNext}
        onClose={handleClose}
      />
    </>
  );
};

export default StreamManager;
