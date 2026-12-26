import { ActivityIndicator, Modal, StatusBar, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface StreamLoaderProps {
  visible: boolean;
  message: string;
  title?: string;
  isError?: boolean;
  onClose: () => void;
  onRetry?: () => void;
  // Set when the stream's audio can't play on this phone
  audioWarning?: string | null;
  onPickAnother?: () => void;
  onOpenVlc?: () => void;
  onPlayAnyway?: () => void;
}

const WarningButton = ({
  label,
  onPress,
  primary = false,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    className={`rounded-md py-3 mt-3 w-full max-w-[280px] items-center ${primary ? "bg-[#E53935]" : "bg-[#1d1d1d]"}`}
  >
    <Text className="text-white" style={{ fontFamily: "Poppins_700Bold" }}>
      {label}
    </Text>
  </TouchableOpacity>
);

const StreamLoader = ({
  visible,
  message,
  title,
  isError,
  onClose,
  onRetry,
  audioWarning,
  onPickAnother,
  onOpenVlc,
  onPlayAnyway,
}: StreamLoaderProps) => {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" />
      <View className="flex-1 bg-black/95 justify-center items-center px-8">
        {/* Close button */}
        <TouchableOpacity
          onPress={onClose}
          className="absolute top-14 left-5 p-2"
          hitSlop={16}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>

        {audioWarning ? (
          <>
            <Ionicons name="volume-mute-outline" size={64} color="#E53935" />
            <Text
              className="text-white text-xl mt-6 text-center"
              style={{ fontFamily: "Poppins_700Bold" }}
            >
              No sound on this phone
            </Text>
            <Text
              className="text-[#888] text-sm mt-2 mb-3 text-center"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              This source's audio ({audioWarning}) isn't supported on this phone. Pick another
              source, or open it in VLC to hear it.
            </Text>
            {onPickAnother && <WarningButton label="Pick another source" onPress={onPickAnother} primary />}
            {onOpenVlc && <WarningButton label="Open in VLC" onPress={onOpenVlc} />}
            {onPlayAnyway && <WarningButton label="Play without sound" onPress={onPlayAnyway} />}
          </>
        ) : isError ? (
          <>
            <Ionicons name="alert-circle-outline" size={64} color="#F44336" />
            <Text
              className="text-white text-xl mt-6 text-center"
              style={{ fontFamily: "Poppins_700Bold" }}
            >
              Stream Failed
            </Text>
            <Text
              className="text-[#888] text-sm mt-2 text-center"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              {message}
            </Text>
            {onRetry && (
              <TouchableOpacity
                onPress={onRetry}
                activeOpacity={0.8}
                className="bg-[#E53935] rounded-md px-8 py-3 mt-6"
              >
                <Text
                  className="text-white"
                  style={{ fontFamily: "Poppins_700Bold" }}
                >
                  Retry
                </Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color="#E53935" />
            {title && (
              <Text
                className="text-white text-lg mt-8 text-center"
                style={{ fontFamily: "Poppins_700Bold" }}
                numberOfLines={2}
              >
                {title}
              </Text>
            )}
            <Text
              className="text-[#888] text-sm mt-3 text-center"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              {message}
            </Text>
            <Text
              className="text-[#555] text-xs mt-6 text-center"
              style={{ fontFamily: "Poppins_400Regular" }}
            >
              This may take 10-30 seconds...
            </Text>
          </>
        )}
      </View>
    </Modal>
  );
};

export default StreamLoader;
