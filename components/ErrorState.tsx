import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type ErrorStateProps = {
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
};

const ErrorState = ({
  message = "Something went wrong",
  onRetry,
  retryLabel = "Try Again",
}: ErrorStateProps) => {
  return (
    <View className="flex-1 items-center justify-center py-16 px-6">
      <View className="w-16 h-16 rounded-full bg-[#2a2a2a] items-center justify-center mb-4">
        <Ionicons name="cloud-offline-outline" size={32} color="#666" />
      </View>

      <Text
        className="text-[#888] text-base text-center mb-2"
        style={{ fontFamily: "Poppins_700Bold" }}
      >
        Oops!
      </Text>

      <Text
        className="text-[#666] text-sm text-center mb-6 max-w-[250px]"
        style={{ fontFamily: "Poppins_400Regular" }}
      >
        {message}
      </Text>

      {onRetry && (
        <TouchableOpacity
          className="bg-[#333] px-8 py-3 rounded-full flex-row items-center"
          onPress={onRetry}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh" size={18} color="#fff" />
          <Text
            className="text-white ml-2"
            style={{ fontFamily: "Poppins_400Regular" }}
          >
            {retryLabel}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

export default ErrorState;
