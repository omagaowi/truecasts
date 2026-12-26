import { API_BASE_URL } from "./api";

const TIMEOUT_MS = 3000;

// "Online" here means the Truestream API answers; that's what streaming actually needs
export async function isApiReachable(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/streaming/stream-stats`, {
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
