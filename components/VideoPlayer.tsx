import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { LibVlcPlayerView, LibVlcPlayerViewRef } from "expo-libvlc-player";
import Slider from "@react-native-community/slider";
import { HistoryInput, useLibraryStore } from "~/lib/libraryStore";
import type { ConvertedSource } from "~/lib/useStream";

export type PlaybackMedia = Omit<HistoryInput, "watch_timestamp" | "duration" | "episode_title"> & {
  resumeFrom?: number;
  resumeFraction?: number;
  episodeTitle?: string;
  // Started from the Downloads screen: Prev/Next stay within downloaded episodes
  fromDownloads?: boolean;
};

interface VideoPlayerProps {
  visible: boolean;
  streamUrl: string | null;
  title?: string;
  media?: PlaybackMedia;
  // Set when audio is converted on the server: seeking restarts the stream at a new start time
  converted?: ConvertedSource | null;
  // "vlc" plays through libVLC (codecs the phone can't decode); "native" uses the phone's player
  engine?: "native" | "vlc";
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onNearEnd?: () => void;
  // Re-adds the torrent on the server and re-selects the file around this fraction of it
  onReconnect?: (fraction: number) => Promise<void>;
  // VLC still fails after reconnecting; returns true if the parent takes over (converted audio)
  onVlcFailed?: (positionMs: number) => boolean;
  onClose: () => void;
}

const SAVE_INTERVAL_MS = 10000;
// Seconds of playback before an item counts as watched enough to save
const MIN_SAVE_POSITION_MS = 5000;
const SEEK_STEP_S = 10;
// How long before the end to start preparing the next episode
const PREPARE_NEXT_BEFORE_END_MS = 15 * 60 * 1000;
// Automatic reconnects allowed before the error is shown; the count resets after a minute of playback
const MAX_RECONNECTS = 3;
const RECONNECT_RESET_MS = 60 * 1000;
// VLC reports a stop (not an end) when a file finishes; within this much of the end it counts as ended
const VLC_END_SLACK_MS = 5000;
// Time updates closer together than this are dropped (expo-video reports every 500 ms too)
const VLC_TIME_STEP_MS = 500;
// Changing `options` makes the VLC view recreate its player, so they're memoised per source/start
const VLC_HTTP_OPTIONS = ["--network-caching=5000"];
const VLC_FILE_OPTIONS = ["--file-caching=1000"];
const VLC_TRACKS = { subtitle: -1 };

function isRemoteUrl(url: string | null): boolean {
  return !!url && url.startsWith("http");
}

// Errors from the phone's player meaning "can't decode this", as opposed to network failures
function isDecoderError(message?: string): boolean {
  if (!message) return false;
  if (/timeout|response code|unable to connect|http|network|source error/i.test(message)) return false;
  return /decod|codec|renderer|format_unsupported|exceeds|no_exceeds|unsupported/i.test(message);
}

function formatTime(millis: number): string {
  const totalSeconds = Math.floor(millis / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

const VideoPlayer = ({
  visible,
  streamUrl,
  title,
  media,
  converted = null,
  engine = "native",
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onNearEnd,
  onReconnect,
  onVlcFailed,
  onClose,
}: VideoPlayerProps) => {
  // The phone's player switches to VLC by itself if it hits a decoder error on this stream
  const [nativeFailedFor, setNativeFailedFor] = useState<string | null>(null);
  const useVlc =
    !converted && !!streamUrl && (engine === "vlc" || nativeFailedFor === streamUrl);

  // Where the current converted stream starts; a new converted source begins at the resume point
  const [convertedSeek, setConvertedSeek] = useState<{
    base: string;
    startMs: number;
    attempt?: number;
  } | null>(null);
  const convertedStartMs = converted
    ? convertedSeek?.base === converted.baseUrl
      ? convertedSeek.startMs
      : media?.resumeFrom ?? 0
    : 0;

  const playbackUrl = converted
    ? `${converted.baseUrl}?start=${Math.floor(convertedStartMs / 1000)}${
        convertedSeek?.attempt ? `&r=${convertedSeek.attempt}` : ""
      }`
    : streamUrl;
  const source = visible && playbackUrl && !useVlc ? { uri: playbackUrl } : null;
  const player = useVideoPlayer(source, (p) => {
    p.timeUpdateEventInterval = 0.5;
    if (!converted && media?.resumeFrom) p.currentTime = media.resumeFrom / 1000;
    p.play();
  });

  const { isPlaying: nativePlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });
  const { status: nativeStatus, error: nativeError } = useEvent(player, "statusChange", {
    status: player.status,
    error: undefined,
  });
  const { currentTime } = useEvent(player, "timeUpdate", {
    currentTime: player.currentTime,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  });

  // --- VLC engine state. The VLC view is recreated whenever its source string changes, starting
  // at `vlcStart.startMs`; a reconnect changes the source by adding an attempt marker.
  const vlcRef = useRef<LibVlcPlayerViewRef>(null);
  const [vlcStart, setVlcStart] = useState<{ base: string; startMs: number; attempt: number } | null>(
    null
  );
  const vlcStartMs =
    vlcStart?.base === streamUrl ? vlcStart.startMs : media?.resumeFrom ?? 0;
  const vlcAttempt = vlcStart?.base === streamUrl ? vlcStart.attempt : 0;
  // The start position is a media option so VLC opens the file there. The view's `time` prop seeks
  // with setTime() while the stream is still opening, which froze HEVC video (audio kept going).
  const vlcStartSec = Math.floor(vlcStartMs / 1000);
  const vlcOptions = useMemo(
    () => [
      ...(isRemoteUrl(streamUrl) ? VLC_HTTP_OPTIONS : VLC_FILE_OPTIONS),
      ...(vlcStartSec > 0 ? [`:start-time=${vlcStartSec}`] : []),
    ],
    [streamUrl, vlcStartSec]
  );
  const vlcSource =
    visible && useVlc && streamUrl
      ? vlcAttempt && streamUrl.startsWith("http")
        ? `${streamUrl}${streamUrl.includes("?") ? "&" : "?"}r=${vlcAttempt}`
        : streamUrl
      : null;
  const [vlcState, setVlcState] = useState<{
    source: string | null;
    status: "loading" | "readyToPlay" | "error";
    error: string | null;
    playing: boolean;
    buffering: boolean;
    timeMs: number;
    lengthMs: number;
  }>({ source: null, status: "loading", error: null, playing: false, buffering: true, timeMs: 0, lengthMs: 0 });
  // State from a previous VLC source never leaks into a new one
  const vlc =
    vlcState.source === vlcSource
      ? vlcState
      : { source: vlcSource, status: "loading" as const, error: null, playing: false, buffering: true, timeMs: vlcStartMs, lengthMs: vlcState.lengthMs };
  // VLC fires time/buffering events many times a second; returning the same state object for
  // no-op updates skips the re-render (re-rendering on each one pegged the CPU and froze the UI)
  const updateVlc = (patch: Partial<typeof vlcState>) =>
    setVlcState((prev) => {
      const base =
        prev.source === vlcSource
          ? prev
          : { source: vlcSource, status: "loading" as const, error: null, playing: false, buffering: true, timeMs: vlcStartMs, lengthMs: prev.lengthMs };
      const changed = (Object.keys(patch) as (keyof typeof vlcState)[]).some(
        (k) => base[k] !== patch[k]
      );
      return changed || base !== prev ? { ...base, ...patch } : prev;
    });
  const vlcErrored = useRef(false);
  const vlcPendingSeekMs = useRef<number | null>(null);
  useEffect(() => {
    vlcErrored.current = false;
    vlcPendingSeekMs.current = null;
  }, [vlcSource]);
  // Length is per file, not per attempt
  useEffect(() => {
    setVlcState((prev) => ({ ...prev, lengthMs: 0 }));
  }, [streamUrl]);

  const status = useVlc ? vlc.status : nativeStatus;
  const errorMessage = useVlc ? vlc.error : nativeError?.message;
  const isPlaying = useVlc ? vlc.playing : nativePlaying;

  const [showControls, setShowControls] = useState(true);
  // Locked: only progress, times, play/pause (long press) and unlock stay usable
  const [locked, setLocked] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const hideControlsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedAt = useRef(0);
  const resumeAppliedFor = useRef<string | null>(null);
  const nearEndFiredFor = useRef<string | null>(null);

  // Converted streams restart at 0 from their start time and don't know the full length
  const position = useVlc ? vlc.timeMs : convertedStartMs + currentTime * 1000;
  const duration = useVlc
    ? vlc.lengthMs
    : converted
      ? converted.durationMs
      : (player.duration || 0) * 1000;

  const seekTo = (ms: number) => {
    const target = Math.max(0, duration > 0 ? Math.min(ms, duration - 1000) : ms);
    if (useVlc) {
      updateVlc({ timeMs: target });
      if (vlc.status === "readyToPlay") vlcRef.current?.seek(target, "time").catch(() => {});
      else vlcPendingSeekMs.current = target;
    } else if (converted) setConvertedSeek({ base: converted.baseUrl, startMs: target });
    else player.currentTime = target / 1000;
  };
  const play = () => {
    if (useVlc) vlcRef.current?.play().catch(() => {});
    else player.play();
  };
  const pause = () => {
    if (useVlc) vlcRef.current?.pause().catch(() => {});
    else player.pause();
  };

  const [reconnecting, setReconnecting] = useState(false);
  const [handedOffFor, setHandedOffFor] = useState<string | null>(null);
  const reconnects = useRef({ count: 0, lastAt: 0 });
  // Position to restore once a reloaded (non-converted) stream is ready
  const pendingSeekMs = useRef<number | null>(null);
  const isRemote = !!streamUrl && streamUrl.startsWith("http");
  const isBuffering =
    reconnecting || (useVlc ? vlc.status === "loading" || (vlc.buffering && !vlc.playing) : nativeStatus === "loading");
  const canReconnect = () => {
    if (Date.now() - reconnects.current.lastAt > RECONNECT_RESET_MS) reconnects.current.count = 0;
    return isRemote && !!onReconnect && reconnects.current.count < MAX_RECONNECTS;
  };

  // The phone's player can't decode this video or audio: continue in VLC from the same spot
  useEffect(() => {
    if (useVlc || nativeStatus !== "error" || converted || !streamUrl) return;
    if (!isDecoderError(nativeError?.message)) return;
    // Decoder errors often come before anything played: keep the resume point then
    const resumeMs = position > 0 ? position : media?.resumeFrom ?? 0;
    setVlcStart({ base: streamUrl, startMs: resumeMs, attempt: 0 });
    setNativeFailedFor(streamUrl);
  }, [nativeStatus]);

  // Timeouts (server stalled) and 404s (server restarted or dropped an idle torrent) are
  // recovered by re-adding the torrent and reloading at the current position
  useEffect(() => {
    if (status !== "error" || reconnecting) return;
    if (!useVlc && isDecoderError(nativeError?.message) && !converted) return; // switching to VLC
    if (!canReconnect()) {
      // VLC couldn't play it even after reconnecting: let the parent try the converted fallback
      if (useVlc && onVlcFailed?.(position)) setHandedOffFor(streamUrl);
      return;
    }
    const now = Date.now();
    reconnects.current = { count: reconnects.current.count + 1, lastAt: now };

    const resumeMs = position;
    setReconnecting(true);
    (async () => {
      try {
        await onReconnect!(duration > 0 ? resumeMs / duration : 0);
      } catch {
        // Reloading below still retries the stream; if it fails again the next attempt runs
      }
      if (useVlc && streamUrl) {
        setVlcStart({ base: streamUrl, startMs: resumeMs, attempt: now });
      } else if (converted) {
        setConvertedSeek({ base: converted.baseUrl, startMs: resumeMs, attempt: now });
      } else if (streamUrl) {
        pendingSeekMs.current = resumeMs;
        player.replace({ uri: streamUrl });
        player.play();
      }
      setReconnecting(false);
    })();
  }, [status]);

  useEffect(() => {
    if (useVlc || nativeStatus !== "readyToPlay" || pendingSeekMs.current === null) return;
    player.currentTime = pendingSeekMs.current / 1000;
    pendingSeekMs.current = null;
    player.play();
  }, [nativeStatus]);

  // Seeking before load can be reset by the player (local files especially), so apply it once ready
  useEffect(() => {
    if (useVlc || converted || nativeStatus !== "readyToPlay" || !streamUrl || !media?.resumeFrom) return;
    if (resumeAppliedFor.current === streamUrl) return;
    resumeAppliedFor.current = streamUrl;
    if (Math.abs(player.currentTime * 1000 - media.resumeFrom) > 3000) {
      player.currentTime = media.resumeFrom / 1000;
    }
  }, [nativeStatus, streamUrl, media?.resumeFrom]);

  // --- VLC events
  const onVlcPlaying = () => {
    updateVlc({ status: "readyToPlay", playing: true, buffering: false, error: null });
    if (vlcPendingSeekMs.current !== null) {
      const target = vlcPendingSeekMs.current;
      vlcPendingSeekMs.current = null;
      vlcRef.current?.seek(target, "time").catch(() => {});
    }
  };
  const onVlcStopped = () => {
    if (vlcErrored.current) return; // errors also stop the player; already handled
    const nearEnd = vlc.lengthMs > 0 && vlc.timeMs >= vlc.lengthMs - VLC_END_SLACK_MS;
    if (nearEnd || !isRemote) {
      updateVlc({ playing: false, buffering: false });
      handleEndedRef.current();
      return;
    }
    // A remote stream stopping mid-way means the connection dropped: treat it as an error
    vlcErrored.current = true;
    updateVlc({ status: "error", error: "The stream stopped unexpectedly.", playing: false });
  };
  const onVlcError = (message: string) => {
    vlcErrored.current = true;
    updateVlc({ status: "error", error: message || "VLC couldn't play this video.", playing: false });
  };

  const saveProgress = (finished = false) => {
    if (!media || position < MIN_SAVE_POSITION_MS || duration <= 0) return;
    lastSavedAt.current = Date.now();
    const {
      resumeFrom: _from,
      resumeFraction: _fraction,
      episodeTitle: _name,
      fromDownloads: _fromDownloads,
      ...entry
    } = media;
    useLibraryStore.getState().saveProgress({
      ...entry,
      episode_title: media.episodeTitle ?? null,
      watch_timestamp: finished ? duration : position,
      duration,
    });
  };

  useEffect(() => {
    if (isPlaying && Date.now() - lastSavedAt.current >= SAVE_INTERVAL_MS) saveProgress();
  }, [position, isPlaying]);

  useEffect(() => {
    if (!onNearEnd || !streamUrl || duration <= 0 || position <= 0) return;
    if (nearEndFiredFor.current === streamUrl) return;
    if (duration - position <= PREPARE_NEXT_BEFORE_END_MS) {
      nearEndFiredFor.current = streamUrl;
      onNearEnd();
    }
  }, [position, duration, streamUrl, onNearEnd]);

  const goToEpisode = (go?: () => void, finished = false) => {
    if (!go) return;
    saveProgress(finished);
    pause();
    go();
  };

  // End of the video: mark it watched and move on to the next episode when there is one.
  // Kept in a ref because the native end listener is registered once per player.
  const endedFor = useRef<string | null>(null);
  const handleEndedRef = useRef(() => {});
  handleEndedRef.current = () => {
    if (!streamUrl || endedFor.current === streamUrl) return;
    endedFor.current = streamUrl;
    if (hasNext && onNext) goToEpisode(onNext, true);
    else saveProgress(true);
  };
  useEffect(() => {
    const sub = player.addListener("playToEnd", () => handleEndedRef.current());
    return () => sub.remove();
  }, [player]);

  useEffect(() => {
    if (!visible) {
      reconnects.current = { count: 0, lastAt: 0 };
      pendingSeekMs.current = null;
      endedFor.current = null;
      setLocked(false);
      setConvertedSeek(null);
      setVlcStart(null);
    }
  }, [visible]);

  useEffect(() => {
    if (showControls && isPlaying && !isSeeking) {
      hideControlsTimeout.current = setTimeout(() => setShowControls(false), 3000);
    }
    return () => {
      if (hideControlsTimeout.current) clearTimeout(hideControlsTimeout.current);
    };
  }, [showControls, isPlaying, isSeeking]);

  const togglePlayPause = () => {
    if (isPlaying) pause();
    else play();
  };

  const handleSeek = (value: number) => {
    if (duration > 0) seekTo(value * duration);
    setIsSeeking(false);
  };

  const handleClose = async () => {
    saveProgress();
    pause();
    onClose();
  };

  const openInVlc = async () => {
    if (!streamUrl) return;
    pause();
    try {
      await Linking.openURL(`vlc://${streamUrl}`);
    } catch {
      Alert.alert("VLC not found", "Install VLC to play this stream there.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Get VLC",
          onPress: () => Linking.openURL("market://details?id=org.videolan.vlc"),
        },
      ]);
    }
  };

  if (!visible || !streamUrl) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={() => {
        if (!locked) handleClose();
      }}
    >
      <StatusBar hidden />
      <View className="flex-1 bg-black">
        <View className="flex-1 justify-center items-center">
          {useVlc ? (
            // Explicit full size: without it the VLC surface can collapse to 0x0 (audio only)
            <LibVlcPlayerView
              ref={vlcRef}
              source={vlcSource}
              style={{ width: "100%", height: "100%" }}
              contentFit="contain"
              options={vlcOptions}
              tracks={VLC_TRACKS}
              autoplay
              pointerEvents="none"
              onPlaying={onVlcPlaying}
              onPaused={() => updateVlc({ playing: false })}
              onStopped={onVlcStopped}
              onBuffering={({ progress }) => updateVlc({ buffering: progress < 100 })}
              onEncounteredError={({ message }) => onVlcError(message)}
              onTimeChanged={({ value }) => {
                if (Math.abs(value - vlc.timeMs) >= VLC_TIME_STEP_MS) updateVlc({ timeMs: value });
              }}
              onFirstPlay={({ length }) => {
                if (length > 0) updateVlc({ lengthMs: length });
              }}
              onPositionChanged={({ value }) => {
                // Some streams report no length up front; derive it from time / position
                if (vlc.lengthMs <= 0 && value > 0.01 && vlc.timeMs > 0) {
                  updateVlc({ lengthMs: Math.round(vlc.timeMs / value) });
                }
              }}
            />
          ) : (
            <VideoView
              player={player}
              style={{ width: "100%", height: "100%" }}
              contentFit="contain"
              nativeControls={false}
              surfaceType="textureView"
              pointerEvents="none"
            />
          )}
          {/* The native video view swallows touches, so taps are caught by a layer above it */}
          <Pressable
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            onPress={() => setShowControls((prev) => !prev)}
          />

          {isBuffering && (
            <View className="absolute inset-0 justify-center items-center" pointerEvents="none">
              <ActivityIndicator size="large" color="#E53935" />
            </View>
          )}

          {status === "error" && !reconnecting && !canReconnect() && handedOffFor !== streamUrl && !(!useVlc && !converted && isDecoderError(errorMessage ?? undefined)) && (
            <View className="absolute inset-0 justify-center items-center px-10" pointerEvents="none">
              <Ionicons name="alert-circle-outline" size={40} color="#F44336" />
              <Text
                className="text-white text-sm mt-3 text-center"
                style={{ fontFamily: "Poppins_400Regular" }}
              >
                {errorMessage ?? "This video couldn't be played. Try another source."}
              </Text>
            </View>
          )}
        </View>

        {showControls && (
          <View className="absolute inset-0" pointerEvents="box-none">
            {!locked && (
            <View className="flex-row items-center px-4 pt-12 pb-4 bg-black/50">
              <TouchableOpacity onPress={handleClose} hitSlop={16} className="p-2">
                <Ionicons name="arrow-back" size={24} color="#fff" />
              </TouchableOpacity>
              <View className="ml-3 flex-1">
                <Text
                  className="text-white text-base"
                  style={{ fontFamily: "Poppins_700Bold" }}
                  numberOfLines={1}
                >
                  {media?.title ?? title}
                </Text>
                {media?.season != null && media?.episode != null && (
                  <Text
                    className="text-white/70 text-xs"
                    style={{ fontFamily: "Poppins_400Regular" }}
                    numberOfLines={1}
                  >
                    S{media.season} E{media.episode}
                    {media.episodeTitle ? ` • ${media.episodeTitle}` : ""}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={openInVlc}
                hitSlop={12}
                className="flex-row items-center bg-white/15 rounded-md px-3 py-2 ml-auto"
              >
                <Ionicons name="open-outline" size={16} color="#fff" />
                <Text className="text-white text-xs ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
                  Open in VLC
                </Text>
              </TouchableOpacity>
            </View>

            )}

            <View className="flex-1 flex-row justify-center items-center" pointerEvents="box-none">
              {!locked && (
                <TouchableOpacity
                  onPress={() => seekTo(position - SEEK_STEP_S * 1000)}
                  className="p-4 mx-6"
                  activeOpacity={0.7}
                >
                  <Ionicons name="play-back" size={32} color="#fff" />
                </TouchableOpacity>
              )}
              <View className="items-center">
                <TouchableOpacity
                  onPress={locked ? undefined : togglePlayPause}
                  onLongPress={locked ? togglePlayPause : undefined}
                  delayLongPress={500}
                  className="w-20 h-20 rounded-full bg-white/20 justify-center items-center"
                  activeOpacity={0.7}
                >
                  <Ionicons name={isPlaying ? "pause" : "play"} size={40} color="#fff" />
                </TouchableOpacity>
                {locked && (
                  <Text
                    className="text-white/70 text-xs mt-2"
                    style={{ fontFamily: "Poppins_400Regular" }}
                  >
                    Hold to {isPlaying ? "pause" : "play"}
                  </Text>
                )}
              </View>
              {!locked && (
                <TouchableOpacity
                  onPress={() => seekTo(position + SEEK_STEP_S * 1000)}
                  className="p-4 mx-6"
                  activeOpacity={0.7}
                >
                  <Ionicons name="play-forward" size={32} color="#fff" />
                </TouchableOpacity>
              )}
            </View>

            <View className="px-4 pb-10 pt-4 bg-black/50">
              <View className="flex-row items-center mb-2">
                <Text className="text-white text-xs w-14" style={{ fontFamily: "Poppins_400Regular" }}>
                  {formatTime(position)}
                </Text>
                <Slider
                  style={{ flex: 1, height: 40 }}
                  minimumValue={0}
                  maximumValue={1}
                  value={duration > 0 ? position / duration : 0}
                  onSlidingStart={() => setIsSeeking(true)}
                  onSlidingComplete={handleSeek}
                  disabled={locked}
                  minimumTrackTintColor="#E53935"
                  maximumTrackTintColor="#666"
                  thumbTintColor={locked ? "transparent" : "#E53935"}
                />
                <Text
                  className="text-white text-xs w-14 text-right"
                  style={{ fontFamily: "Poppins_400Regular" }}
                >
                  {formatTime(duration)}
                </Text>
              </View>
              <View className="flex-row items-center">
                <TouchableOpacity
                  onPress={() => setLocked((v) => !v)}
                  hitSlop={12}
                  className="flex-row items-center bg-white/15 rounded-md px-3 py-2"
                  accessibilityLabel={locked ? "Unlock controls" : "Lock controls"}
                >
                  <Ionicons name={locked ? "lock-closed" : "lock-open-outline"} size={16} color="#fff" />
                  <Text className="text-white text-xs ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
                    {locked ? "Unlock" : "Lock"}
                  </Text>
                </TouchableOpacity>
                {!locked && (hasPrev || hasNext) && (
                  <View className="flex-row ml-auto">
                    {hasPrev && (
                      <TouchableOpacity
                        onPress={() => goToEpisode(onPrev)}
                        hitSlop={12}
                        className="flex-row items-center bg-white/15 rounded-md px-3 py-2"
                      >
                        <Ionicons name="play-skip-back" size={16} color="#fff" />
                        <Text className="text-white text-xs ml-2" style={{ fontFamily: "Poppins_700Bold" }}>
                          Prev
                        </Text>
                      </TouchableOpacity>
                    )}
                    {hasNext && (
                      <TouchableOpacity
                        onPress={() => goToEpisode(onNext)}
                        hitSlop={12}
                        className="flex-row items-center bg-white/15 rounded-md px-3 py-2 ml-3"
                      >
                        <Text className="text-white text-xs mr-2" style={{ fontFamily: "Poppins_700Bold" }}>
                          Next
                        </Text>
                        <Ionicons name="play-skip-forward" size={16} color="#fff" />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

export default VideoPlayer;
