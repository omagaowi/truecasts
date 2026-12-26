import {
  completeHandler,
  createDownloadTask,
  directories,
  DownloadTask,
  getExistingDownloadTasks,
  setConfig,
} from "@kesha-antonov/react-native-background-downloader";
import { PermissionsAndroid, Platform } from "react-native";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system/legacy";
import { addTorrent, getAudioInfo, getStreamUrl, selectFile, VideoFile } from "./api";
import { DownloadItem, useDownloadsStore } from "./downloadsStore";
import { matchesEpisode } from "./useStream";
import { loadSources, rankEfficientSources, resolutionFloor } from "./sources";

const ALBUM_NAME = "Truestream";
const PROGRESS_SAVE_INTERVAL_MS = 1000;

const tasks = new Map<string, DownloadTask>();
const lastProgressSave = new Map<string, number>();
let initialized = false;
let running = false;

const store = () => useDownloadsStore.getState();
const getItem = (id: string) => store().items.find((d) => d.id === id);

// Items that hold the single download slot; a paused item keeps holding it so the queue waits
const ACTIVE = new Set(["preparing", "downloading", "paused"]);

function safeFileName(item: DownloadItem, fileName: string) {
  const ext = fileName.match(/\.[a-z0-9]{2,4}$/i)?.[0] ?? ".mp4";
  const label =
    item.season !== null && item.episode !== null
      ? `${item.title} S${String(item.season).padStart(2, "0")}E${String(item.episode).padStart(2, "0")}`
      : item.title;
  return `${label.replace(/[^\w\- ]+/g, "").trim()}${ext}`;
}

export function pickFile(files: VideoFile[], item: Pick<DownloadItem, "season" | "episode">): VideoFile | null {
  const target =
    item.season !== null && item.episode !== null
      ? { season: item.season, episode: item.episode }
      : null;
  const matching = target ? files.filter((f) => matchesEpisode(f.name, target)) : [];
  const pool = matching.length > 0 ? matching : files;
  return pool.reduce<VideoFile | null>((a, f) => (!a || f.size > a.size ? f : a), null);
}

// How many auto-pick candidates to audio-check before settling for the best one
const AUDIO_CHECK_CANDIDATES = 3;

async function loadFile(magnet: string, item: DownloadItem) {
  const torrent = await addTorrent(magnet);
  const file = pickFile(torrent.videoFiles, item);
  if (!file) throw new Error("No video file found in this source.");
  return { infoHash: torrent.infoHash, file };
}

// Season downloads have no source yet: pick one, skipping sources whose audio the phone can't play
async function autoPickSource(item: DownloadItem) {
  const torrents = await loadSources(
    item.season !== null && item.episode !== null
      ? { type: "episode", tmdbId: item.tmdb_id, season: item.season, episode: item.episode }
      : { type: "movie", tmdbId: item.tmdb_id }
  );
  const kind = item.season !== null && item.episode !== null ? "episode" : "movie";
  const ranked = rankEfficientSources(torrents, resolutionFloor(null), kind);
  if (ranked.length === 0) throw new Error("No sources found.");

  for (const option of ranked.slice(0, AUDIO_CHECK_CANDIDATES)) {
    try {
      const loaded = await loadFile(option.magnet, item);
      await selectFile(loaded.infoHash, loaded.file.index);
      const audio = await getAudioInfo(loaded.infoHash, loaded.file.index).catch(() => null);
      if (!audio || audio.supported) return { magnet: option.magnet, ...loaded };
    } catch {
      // Try the next candidate
    }
  }
  return { magnet: ranked[0].magnet, ...(await loadFile(ranked[0].magnet, item)) };
}

// Loads the torrent on the server and asks it to fetch the whole file
async function prepareOnServer(item: DownloadItem) {
  let loaded: { infoHash: string; file: VideoFile };
  if (item.magnet) {
    loaded = await loadFile(item.magnet, item);
  } else {
    const picked = await autoPickSource(item);
    store().update(item.id, { magnet: picked.magnet });
    loaded = { infoHash: picked.infoHash, file: picked.file };
  }
  await selectFile(loaded.infoHash, loaded.file.index, 0, true);
  return loaded;
}

async function saveToMovies(location: string): Promise<string> {
  const uri = location.startsWith("file://") ? location : `file://${location}`;
  try {
    const permission = await MediaLibrary.getPermissionsAsync(false, ["video"]);
    if (!permission.granted) return uri;
    const asset = await MediaLibrary.createAssetAsync(uri);
    const album = await MediaLibrary.getAlbumAsync(ALBUM_NAME);
    if (album) await MediaLibrary.addAssetsToAlbumAsync([asset], album, false);
    else await MediaLibrary.createAlbumAsync(ALBUM_NAME, asset, false);
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    return asset.uri;
  } catch {
    // Without media access the file stays in app storage, still playable in-app
    return uri;
  }
}

function attachHandlers(task: DownloadTask) {
  const id = task.id;
  tasks.set(id, task);

  task
    .begin(({ expectedBytes }) => {
      store().update(id, { status: "downloading", bytes_total: expectedBytes, error: null });
    })
    .progress(({ bytesDownloaded, bytesTotal }) => {
      const last = lastProgressSave.get(id) ?? 0;
      if (Date.now() - last < PROGRESS_SAVE_INTERVAL_MS) return;
      lastProgressSave.set(id, Date.now());
      store().update(id, { bytes_downloaded: bytesDownloaded, bytes_total: bytesTotal });
    })
    .done(async ({ location, bytesTotal }) => {
      tasks.delete(id);
      const fileUri = await saveToMovies(location);
      store().update(id, {
        status: "completed",
        bytes_downloaded: bytesTotal,
        bytes_total: bytesTotal,
        file_uri: fileUri,
        temp_path: null,
      });
      completeHandler(id);
      runQueue();
    })
    .error(({ error }) => {
      tasks.delete(id);
      if (!getItem(id)) return;
      store().update(id, { status: "failed", error });
      runQueue();
    });
}

async function startItem(item: DownloadItem) {
  store().update(item.id, { status: "preparing", error: null });
  try {
    const { infoHash, file } = await prepareOnServer(item);
    const current = getItem(item.id);
    if (!current || current.status !== "preparing") return;

    const destination = `${directories.documents}/${safeFileName(item, file.name)}`;
    store().update(item.id, {
      info_hash: infoHash,
      file_index: file.index,
      file_name: file.name,
      bytes_total: file.size,
      temp_path: destination,
    });

    const task = createDownloadTask({
      id: item.id,
      url: getStreamUrl(infoHash, file.index),
      destination,
      metadata: { id: item.id },
      notificationTitle:
        item.season !== null ? `${item.title} S${item.season}E${item.episode}` : item.title,
      isAllowedOverMetered: true,
      isAllowedOverRoaming: true,
    });
    attachHandlers(task);
    task.start();
    store().update(item.id, { status: "downloading" });
  } catch (err) {
    store().update(item.id, {
      status: "failed",
      error: err instanceof Error ? err.message : "Couldn't start this download.",
    });
    runQueue();
  }
}

// Starts the oldest queued item unless something already holds the slot
export function runQueue() {
  if (running) return;
  running = true;
  try {
    const items = store().items;
    if (items.some((d) => ACTIVE.has(d.status))) return;
    const next = items.find((d) => d.status === "queued");
    if (next) startItem(next);
  } finally {
    running = false;
  }
}

export async function pauseDownload(id: string) {
  const task = tasks.get(id);
  if (task) await task.pause().catch(() => {});
  store().update(id, { status: "paused" });
}

export async function resumeDownload(id: string) {
  const item = getItem(id);
  if (!item) return;
  store().update(id, { status: "preparing", error: null });
  try {
    // The server may have dropped the torrent while paused, so load it again first
    await prepareOnServer(item);
    const task = tasks.get(id);
    if (task) {
      await task.resume();
      store().update(id, { status: "downloading" });
    } else {
      store().update(id, { status: "queued", bytes_downloaded: 0 });
      runQueue();
    }
  } catch (err) {
    store().update(id, {
      status: "paused",
      error: err instanceof Error ? err.message : "Couldn't resume this download.",
    });
  }
}

export async function cancelDownload(id: string) {
  const item = getItem(id);
  const task = tasks.get(id);
  tasks.delete(id);
  if (task) await task.stop().catch(() => {});
  if (item?.temp_path) {
    await FileSystem.deleteAsync(`file://${item.temp_path}`, { idempotent: true }).catch(() => {});
  }
  store().remove(id);
  runQueue();
}

export async function deleteDownload(id: string) {
  const item = getItem(id);
  if (!item) return;
  if (item.status !== "completed") return cancelDownload(id);
  const uri = item.file_uri;
  if (uri?.startsWith("file://")) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  } else if (uri) {
    try {
      const assets = await MediaLibrary.getAssetsAsync({ mediaType: "video", first: 500 });
      const asset = assets.assets.find((a) => a.uri === uri);
      if (asset) await MediaLibrary.deleteAssetsAsync([asset]);
    } catch {
      // The file may already be gone; drop the entry either way
    }
  }
  store().remove(id);
}

export function retryDownload(id: string) {
  tasks.get(id)?.stop().catch(() => {});
  tasks.delete(id);
  store().update(id, { status: "queued", error: null, bytes_downloaded: 0 });
  runQueue();
}

export async function requestDownloadPermissions() {
  // Android 13+ hides the download progress notification without this
  if (Platform.OS === "android" && Platform.Version >= 33) {
    try {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    } catch {
      // Downloads still run; there's just no notification
    }
  }
  try {
    await MediaLibrary.requestPermissionsAsync(false, ["video"]);
  } catch {
    // Downloads still work without it; files just stay in app storage
  }
}

// Reconnects to downloads that kept running while the app was closed, then resumes the queue
export async function initDownloadQueue() {
  if (initialized) return;
  initialized = true;
  if (!useDownloadsStore.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const unsubscribe = useDownloadsStore.persist.onFinishHydration(() => {
        unsubscribe();
        resolve();
      });
    });
  }
  setConfig({ progressInterval: PROGRESS_SAVE_INTERVAL_MS, showNotificationsEnabled: true });

  try {
    const existing = await getExistingDownloadTasks();
    for (const task of existing) {
      const item = getItem(task.id);
      if (!item) {
        await task.stop().catch(() => {});
        continue;
      }
      attachHandlers(task);
      if (task.state === "PAUSED") store().update(task.id, { status: "paused" });
      else if (task.state === "DOWNLOADING" || task.state === "PENDING") {
        store().update(task.id, {
          status: "downloading",
          bytes_downloaded: task.bytesDownloaded,
          bytes_total: task.bytesTotal,
        });
      }
    }
  } catch {
    // Nothing to reconnect to
  }

  // Anything left mid-prepare or mid-download with no live task gets another go
  for (const item of store().items) {
    if ((item.status === "preparing" || item.status === "downloading") && !tasks.has(item.id)) {
      store().update(item.id, { status: "queued" });
    }
  }
  runQueue();
}
