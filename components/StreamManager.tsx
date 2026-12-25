import { useState, useCallback } from "react";
import { useStream, EpisodeTarget } from "~/lib/useStream";
import { TorrentOption } from "~/lib/qualitySheet";
import StreamLoader from "./StreamLoader";
import VideoPlayer from "./VideoPlayer";

interface StreamManagerProps {
  onStreamStart?: () => void;
  onStreamEnd?: () => void;
}

let streamManagerCallback:
  | ((option: TorrentOption, title: string, target?: EpisodeTarget) => void)
  | null = null;

export const startStreamFromQuality = (
  option: TorrentOption,
  title: string,
  target?: EpisodeTarget
) => {
  console.log("[StreamManager] startStreamFromQuality called:", title, "callback exists:", !!streamManagerCallback);
  streamManagerCallback?.(option, title, target);
};

const StreamManager = ({ onStreamStart, onStreamEnd }: StreamManagerProps) => {
  const stream = useStream();
  const [title, setTitle] = useState<string>("");
  const [currentMagnet, setCurrentMagnet] = useState<string | null>(null);
  const [currentTarget, setCurrentTarget] = useState<EpisodeTarget | undefined>();
  const [showLoader, setShowLoader] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  const handleStartStream = useCallback(
    async (option: TorrentOption, movieTitle: string, target?: EpisodeTarget) => {
      console.log("[StreamManager] handleStartStream:", movieTitle);
      setTitle(movieTitle);
      setCurrentMagnet(option.magnet);
      setCurrentTarget(target);
      setShowLoader(true);
      setShowPlayer(false);
      onStreamStart?.();

      try {
        const url = await stream.startStream(option.magnet, target);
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
        currentTarget
      );
    }
  }, [currentMagnet, currentTarget, title, stream, handleStartStream]);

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
        onClose={handleClose}
      />
    </>
  );
};

export default StreamManager;
