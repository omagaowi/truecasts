import { ChevronLeft, Download } from "lucide-react-native"
import { TouchableOpacity, View } from "react-native"
import { useRouter } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"

const DetailsBar = ({ showDownload = false }: { showDownload?: boolean }) => {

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
            {showDownload && (
                <TouchableOpacity activeOpacity={0.7}>
                    <Download color="#E53935" size={22} />
                </TouchableOpacity>
            )}
        </View>
    )
}

export default DetailsBar
