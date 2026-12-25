import { useState, useCallback } from "react";
import { useStream, EpisodeTarget } from "~/lib/useStream";
import { TorrentOption } from "~/lib/qualitySheet";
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

const StreamManager = ({ onStreamStart, onStreamEnd }: StreamManagerProps) => {
  const stream = useStream();
  const [title, setTitle] = useState<string>("");
  const [currentMagnet, setCurrentMagnet] = useState<string | null>(null);
  const [currentTarget, setCurrentTarget] = useState<EpisodeTarget | undefined>();
  const [media, setMedia] = useState<PlaybackMedia | undefined>();
  const [showLoader, setShowLoader] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  const handleStartStream = useCallback(
    async (option: TorrentOption, movieTitle: string, target?: EpisodeTarget, nextMedia?: PlaybackMedia) => {
      console.log("[StreamManager] handleStartStream:", movieTitle);
      setTitle(movieTitle);
      setCurrentMagnet(option.magnet);
      setCurrentTarget(target);
      setMedia(nextMedia);
      setShowLoader(true);
      setShowPlayer(false);
      onStreamStart?.();

      try {
        const url = await stream.startStream(option.magnet, target, nextMedia?.resumeFraction);
        console.log("[StreamManager] Stream ready, showing player. URL:", url);
        setShowLoader(false);
        setShowPlayer(true);
      } catch (err) {
        console.error("[StreamManager] Stream failed:", err);
        // Error state is handled by useStream
      }
    },
    [stream, onStreamStart]
  );

  // Register callback for external calls
  streamManagerCallback = handleStartStream;

  const handleClose = useCallback(() => {
    setShowLoader(false);
    setShowPlayer(false);
    stream.reset();
    setCurrentMagnet(null);
    onStreamEnd?.();
  }, [stream, onStreamEnd]);

  const handleRetry = useCallback(() => {
    if (currentMagnet) {
      stream.reset();
      handleStartStream(
        { magnet: currentMagnet } as TorrentOption,
        title,
        currentTarget,
        media
      );
    }
  }, [currentMagnet, currentTarget, media, title, stream, handleStartStream]);

  return (
    <>
      <StreamLoader
        visible={showLoader}
        message={stream.message}
        title={title}
        isError={stream.isError}
        onClose={handleClose}
        onRetry={stream.isError ? handleRetry : undefined}
      />
      <VideoPlayer
        visible={showPlayer}
        streamUrl={stream.streamUrl}
        title={title}
        media={media}
        onClose={handleClose}
      />
    </>
  );
};

export default StreamManager;
