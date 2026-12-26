import { ChevronLeft, Download } from "lucide-react-native"
import { Ionicons } from "@expo/vector-icons"
import { ActivityIndicator, TouchableOpacity, View } from "react-native"
import { useRouter } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"

export type DownloadIndicator = "none" | "downloading" | "queued" | "done"

const DetailsBar = ({
    onDownload,
    downloadState = "none",
}: {
    onDownload?: () => void
    downloadState?: DownloadIndicator
}) => {

    const insets = useSafeAreaInsets()
    const router = useRouter()

    const goBack = () => {
        if (router.canGoBack()) router.back()
        else router.replace("/")
    }

    return (
        <View style={{paddingTop: insets.top }} className="w-full px-[30px] flex-row justify-between items-center h-[100px]">
            <TouchableOpacity activeOpacity={0.7} onPress={goBack} hitSlop={12}>
                <ChevronLeft color="#E53935" />
            </TouchableOpacity>
            {onDownload && (
                <TouchableOpacity activeOpacity={0.7} onPress={onDownload} hitSlop={12}>
                    {downloadState === "downloading" ? (
                        <ActivityIndicator size="small" color="#E53935" />
                    ) : downloadState === "queued" ? (
                        <Ionicons name="time-outline" size={22} color="#E53935" />
                    ) : downloadState === "done" ? (
                        <Ionicons name="checkmark-circle" size={22} color="#E53935" />
                    ) : (
                        <Download size={22} color="#E53935" />
                    )}
                </TouchableOpacity>
            )}
        </View>
    )
}

export default DetailsBar
