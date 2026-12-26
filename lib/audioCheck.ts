import { addTorrent, getAudioInfo, selectFile } from "./api";
import { pickFile } from "./downloadQueue";

export interface SourceAudio {
  supported: boolean;
  label: string;
}

// Loads the source on the server and reads its audio codec; null if it couldn't be checked
export async function checkSourceAudio(
  magnet: string,
  season: number | null,
  episode: number | null
): Promise<SourceAudio | null> {
  try {
    const torrent = await addTorrent(magnet);
    const file = pickFile(torrent.videoFiles, { season, episode });
    if (!file) return null;
    await selectFile(torrent.infoHash, file.index);
    const audio = await getAudioInfo(torrent.infoHash, file.index);
    return { supported: audio.supported, label: audio.labels.join(", ") || "this audio format" };
  } catch {
    return null;
  }
}
