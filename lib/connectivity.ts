import NetInfo, { NetInfoState } from "@react-native-community/netinfo";
import { API_BASE_URL } from "./api";

const TIMEOUT_MS = 3000;
// A recent API check is trusted for this long before asking the server again
const API_RESULT_TTL_MS = 30 * 1000;

let network: NetInfoState | null = null;
let lastApiCheck: { ok: boolean; at: number } | null = null;
let pendingCheck: Promise<boolean> | null = null;
let initialized = false;

// The phone itself says there's no usable connection (no network, or Android found no internet)
function phoneSaysOffline() {
  if (!network) return false;
  return network.isConnected === false || network.isInternetReachable === false;
}

function checkApi(): Promise<boolean> {
  if (pendingCheck) return pendingCheck;
  pendingCheck = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE_URL}/streaming/stream-stats`, {
        signal: controller.signal,
      });
      lastApiCheck = { ok: response.ok, at: Date.now() };
    } catch {
      lastApiCheck = { ok: false, at: Date.now() };
    } finally {
      clearTimeout(timer);
      pendingCheck = null;
    }
    return lastApiCheck.ok;
  })();
  return pendingCheck;
}

// Tracks network changes so offline is known instantly, and re-checks the API in the background
// whenever the connection comes back or changes
export function initConnectivity() {
  if (initialized) return;
  initialized = true;
  try {
    NetInfo.addEventListener((state) => {
      const wasOffline = phoneSaysOffline();
      network = state;
      if (phoneSaysOffline()) {
        lastApiCheck = { ok: false, at: Date.now() };
      } else if (wasOffline || !lastApiCheck) {
        lastApiCheck = null;
        checkApi();
      }
    });
  } catch {
    // Without the native module, fall back to API checks only
  }
}

// "Online" here means the Truestream API answers; that's what streaming actually needs.
// Instant when the phone reports no connection or the API was checked recently; otherwise a
// quick request with a 3 s timeout (also the fallback for slow or flaky networks)
export async function isApiReachable(): Promise<boolean> {
  if (phoneSaysOffline()) return false;
  if (lastApiCheck && Date.now() - lastApiCheck.at < API_RESULT_TTL_MS) return lastApiCheck.ok;
  return checkApi();
}
