import {
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useSearchStore } from "~/lib/searchStore";
import { useRef } from "react";

const SearchBar = () => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const inputRef = useRef<TextInput>(null);

  const { query, setQuery, clear } = useSearchStore();

  const handleCancel = () => {
    clear();
    inputRef.current?.blur();
  };

  return (
    <View
      style={{ paddingTop: insets.top }}
      className="w-full flex-row justify-center items-center py-4 bg-[#000]"
    >
      <View
        style={{ width: width - 90 }}
        className="flex-row items-center bg-[#313131] rounded-2xl h-[43px] px-3"
      >
        <Ionicons name="search" size={18} color="#888" />
        <TextInput
          ref={inputRef}
          placeholder="Search movies & TV"
          placeholderTextColor="#888"
          value={query}
          onChangeText={setQuery}
          className="flex-1 ml-2 text-white"
          style={{ fontFamily: "Poppins_400Regular" }}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={clear}>
            <Ionicons name="close-circle" size={18} color="#888" />
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity onPress={handleCancel} className="ml-3">
        <Text
          className="text-[#E53935]"
          style={{ fontFamily: "Poppins_400Regular" }}
        >
          Cancel
        </Text>
      </TouchableOpacity>
    </View>
  );
};

export default SearchBar;
