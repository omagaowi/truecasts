import { ChevronLeft, Download } from "lucide-react-native"
import { Ionicons } from "@expo/vector-icons"
import { TouchableOpacity, View } from "react-native"
import { useRouter } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"

export type DownloadIndicator = "none" | "active" | "done"

const STATE_ICONS = {
    active: "time-outline",
    done: "checkmark-circle",
} as const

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
                    {downloadState === "none" ? (
                        <Download size={22} color="#E53935" />
                    ) : (
                        <Ionicons name={STATE_ICONS[downloadState]} size={22} color="#E53935" />
                    )}
                </TouchableOpacity>
            )}
        </View>
    )
}

export default DetailsBar
