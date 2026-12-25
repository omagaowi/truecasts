import { useEffect, useRef, useState } from "react";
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
import { Video, ResizeMode, AVPlaybackStatus } from "expo-av";
import Slider from "@react-native-community/slider";
import * as ScreenOrientation from "expo-screen-orientation";
import { HistoryInput, useLibraryStore } from "~/lib/libraryStore";

export type PlaybackMedia = Omit<HistoryInput, "watch_timestamp" | "duration"> & {
  resumeFrom?: number;
};

interface VideoPlayerProps {
  visible: boolean;
  streamUrl: string | null;
  title?: string;
  media?: PlaybackMedia;
  onClose: () => void;
}

const SAVE_INTERVAL_MS = 10000;
// Seconds of playback before an item counts as watched enough to save
const MIN_SAVE_POSITION_MS = 5000;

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

const VideoPlayer = ({ visible, streamUrl, title, media, onClose }: VideoPlayerProps) => {
  const videoRef = useRef<Video>(null);
  const [status, setStatus] = useState<AVPlaybackStatus | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);
  const hideControlsTimeout = useRef<NodeJS.Timeout | null>(null);

  const loaded = status?.isLoaded ? status : null;
  const isPlaying = loaded?.isPlaying ?? false;
  const isBuffering = loaded?.isBuffering ?? false;
  const position = loaded?.positionMillis ?? 0;
  const duration = loaded?.durationMillis ?? 0;
  const lastSavedAt = useRef(0);

  const saveProgress = () => {
    if (!media || position < MIN_SAVE_POSITION_MS || duration <= 0) return;
    lastSavedAt.current = Date.now();
    const { resumeFrom: _resumeFrom, ...entry } = media;
    useLibraryStore.getState().saveProgress({ ...entry, watch_timestamp: position, duration });
  };

  useEffect(() => {
    if (isPlaying && Date.now() - lastSavedAt.current >= SAVE_INTERVAL_MS) saveProgress();
  }, [position, isPlaying]);

  useEffect(() => {
    if (!visible) return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    };
  }, [visible]);

  useEffect(() => {
    if (visible && streamUrl) {
      videoRef.current?.playAsync();
    }
    return () => {
      videoRef.current?.pauseAsync();
    };
  }, [visible, streamUrl]);

  useEffect(() => {
    if (showControls && isPlaying && !isSeeking) {
      hideControlsTimeout.current = setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
    return () => {
      if (hideControlsTimeout.current) {
        clearTimeout(hideControlsTimeout.current);
      }
    };
  }, [showControls, isPlaying, isSeeking]);

  const toggleControls = () => {
    setShowControls((prev) => !prev);
  };

  const togglePlayPause = async () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      await videoRef.current.pauseAsync();
    } else {
      await videoRef.current.playAsync();
    }
  };

  const handleSeek = async (value: number) => {
    if (!videoRef.current || !duration) return;
    await videoRef.current.setPositionAsync(value * duration);
    setIsSeeking(false);
  };

  const handleClose = async () => {
    saveProgress();
    videoRef.current?.pauseAsync();
    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    onClose();
  };

  const openInVlc = async () => {
    if (!streamUrl) return;
    await videoRef.current?.pauseAsync();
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

  const seekBackward = async () => {
    if (!videoRef.current) return;
    const newPosition = Math.max(0, position - 10000);
    await videoRef.current.setPositionAsync(newPosition);
  };

  const seekForward = async () => {
    if (!videoRef.current || !duration) return;
    const newPosition = Math.min(duration, position + 10000);
    await videoRef.current.setPositionAsync(newPosition);
  };

  if (!visible || !streamUrl) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={handleClose}
    >
      <StatusBar hidden />
      <View className="flex-1 bg-black">
        <Pressable
          className="flex-1 justify-center items-center"
          onPress={toggleControls}
        >
          <Video
            ref={videoRef}
            source={{ uri: streamUrl }}
            style={{ width: "100%", height: "100%" }}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay
            onPlaybackStatusUpdate={setStatus}
            onLoad={() => {
              if (media?.resumeFrom) videoRef.current?.setPositionAsync(media.resumeFrom);
            }}
          />

          {/* Buffering indicator */}
          {isBuffering && (
            <View className="absolute inset-0 justify-center items-center">
              <ActivityIndicator size="large" color="#E53935" />
            </View>
          )}
        </Pressable>

        {/* Controls overlay */}
        {showControls && (
          <View className="absolute inset-0">
            {/* Top bar */}
            <View className="flex-row items-center px-4 pt-12 pb-4 bg-black/50">
              <TouchableOpacity
                onPress={handleClose}
                hitSlop={16}
                className="p-2"
              >
                <Ionicons name="arrow-back" size={24} color="#fff" />
              </TouchableOpacity>
              {title && (
                <Text
                  className="text-white text-base ml-3 flex-1"
                  style={{ fontFamily: "Poppins_700Bold" }}
                  numberOfLines={1}
                >
                  {title}
                </Text>
              )}
              <TouchableOpacity
                onPress={openInVlc}
                hitSlop={12}
                className="flex-row items-center bg-white/15 rounded-md px-3 py-2 ml-auto"
              >
                <Ionicons name="open-outline" size={16} color="#fff" />
                <Text
                  className="text-white text-xs ml-2"
                  style={{ fontFamily: "Poppins_700Bold" }}
                >
                  Open in VLC
                </Text>
              </TouchableOpacity>
            </View>

            {/* Center controls */}
            <View className="flex-1 flex-row justify-center items-center">
              <TouchableOpacity
                onPress={seekBackward}
                className="p-4 mx-6"
                activeOpacity={0.7}
              >
                <Ionicons name="play-back" size={32} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={togglePlayPause}
                className="w-20 h-20 rounded-full bg-white/20 justify-center items-center"
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isPlaying ? "pause" : "play"}
                  size={40}
                  color="#fff"
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={seekForward}
                className="p-4 mx-6"
                activeOpacity={0.7}
              >
                <Ionicons name="play-forward" size={32} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Bottom bar with seek */}
            <View className="px-4 pb-10 pt-4 bg-black/50">
              <View className="flex-row items-center mb-2">
                <Text
                  className="text-white text-xs w-14"
                  style={{ fontFamily: "Poppins_400Regular" }}
                >
                  {formatTime(position)}
                </Text>
                <Slider
                  style={{ flex: 1, height: 40 }}
                  minimumValue={0}
                  maximumValue={1}
                  value={duration > 0 ? position / duration : 0}
                  onSlidingStart={() => setIsSeeking(true)}
                  onSlidingComplete={handleSeek}
                  minimumTrackTintColor="#E53935"
                  maximumTrackTintColor="#666"
                  thumbTintColor="#E53935"
                />
                <Text
                  className="text-white text-xs w-14 text-right"
                  style={{ fontFamily: "Poppins_400Regular" }}
                >
                  {formatTime(duration)}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};

export default VideoPlayer;
