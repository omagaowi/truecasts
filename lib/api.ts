export const API_BASE_URL = "https://truestream-api.fly.dev/api/v1";

export interface PopularItem {
  id: number;
  type: "movie" | "tv";
  title: string;
  year: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rating: number;
}

export interface PopularResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: PopularItem[];
}

export async function fetchPopular(
  type: "movie" | "tv",
  page: number = 1
): Promise<PopularResponse> {
  const url = `${API_BASE_URL}/streaming/popular/${type}?page=${page}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      const text = await response.text();
      console.error("[API] Error response:", text);
      throw new Error(`Failed to fetch popular ${type}: ${response.status}`);
    }

    return response.json();
  } catch (err) {
    console.error("[API] Fetch error:", err);
    throw err;
  }
}

export async function fetchPopularMovies(page: number = 1) {
  return fetchPopular("movie", page);
}

export async function fetchPopularTV(page: number = 1) {
  return fetchPopular("tv", page);
}

export interface Trailer {
  key: string;
  name: string;
  type: string;
}

export interface MovieDetails {
  id: number;
  type: "movie";
  title: string;
  year: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rating: number;
  runtime: number;
  genres: string[];
  imdb_id: string | null;
  trailers: Trailer[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile: string | null;
}

export interface CastResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: CastMember[];
}

// React Native's fetch has no timeout, so a dead connection (e.g. a VPN with no internet) hangs forever
const REQUEST_TIMEOUT_MS = 15000;

async function getJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }
    return await response.json();
  } catch (err) {
    if (controller.signal.aborted) throw new Error("Couldn't reach the server. Check your connection.");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchMovie(id: number | string) {
  return getJson<MovieDetails>(`${API_BASE_URL}/streaming/movie/${id}`);
}

export interface Season {
  season_number: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  poster: string | null;
}

export interface Episode {
  episode_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  still: string | null;
  rating: number;
}

export interface TVDetails {
  id: number;
  type: "tv";
  title: string;
  year: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rating: number;
  seasons_count: number;
  episodes_count: number;
  genres: string[];
  status: string;
  seasons: Season[];
  imdb_id: string | null;
}

export interface SeasonDetails {
  tv_id: number;
  season_number: number;
  name: string;
  episodes: Episode[];
}

export function fetchTV(id: number | string) {
  return getJson<TVDetails>(`${API_BASE_URL}/streaming/tv/${id}`);
}

export function fetchSeason(id: number | string, season: number) {
  return getJson<SeasonDetails>(`${API_BASE_URL}/streaming/tv/${id}/season/${season}`);
}

export function fetchMovieCast(id: number | string, page: number = 1) {
  return getJson<CastResponse>(
    `${API_BASE_URL}/streaming/movie/${id}/cast?page=${page}`
  );
}

// === Torrent API ===

export interface TorrentResult {
  title: string;
  magnet: string;
  quality: string;
  size: string;
  seeds: number;
  peers: number;
  source: string;
}

export interface MovieTorrentsResponse {
  movie: {
    id: number;
    title: string;
    year: string;
    imdb_id: string | null;
  };
  torrents: TorrentResult[];
}

export interface TVTorrentsResponse {
  tv: {
    id: number;
    title: string;
    year: string;
    imdb_id: string | null;
  };
  season: number;
  episode: number;
  torrents: TorrentResult[];
}

export function fetchMovieTorrents(tmdbId: number | string) {
  return getJson<MovieTorrentsResponse>(
    `${API_BASE_URL}/streaming/torrents/movie/${tmdbId}`
  );
}

export function fetchTVTorrents(
  tmdbId: number | string,
  season: number,
  episode: number
) {
  return getJson<TVTorrentsResponse>(
    `${API_BASE_URL}/streaming/torrents/tv/${tmdbId}/season/${season}/episode/${episode}`
  );
}

// === Streaming API ===

export interface VideoFile {
  index: number;
  name: string;
  path: string;
  size: number;
  sizeFormatted: string;
  streamUrl: string;
  selectUrl: string;
}

export interface AddTorrentResponse {
  infoHash: string;
  name: string;
  totalSize: number;
  totalSizeFormatted: string;
  fileCount: number;
  videoFiles: VideoFile[];
  allFiles: Array<{
    index: number;
    name: string;
    path: string;
    size: number;
    sizeFormatted: string;
  }>;
}

export interface TorrentStatus {
  infoHash: string;
  name: string;
  totalSize: number;
  files: Array<{
    index: number;
    name: string;
    path: string;
    size: number;
    sizeFormatted: string;
    downloaded: number;
  }>;
  progress: number;
  downloadSpeed: number;
  uploadSpeed: number;
  peers: number;
  selectedFile: number | null;
}

export interface SelectFileResponse {
  success: boolean;
  message: string;
  streamUrl: string;
}

export async function addTorrent(magnet: string): Promise<AddTorrentResponse> {
  const response = await fetch(`${API_BASE_URL}/streaming/stream/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ magnet }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Failed to add torrent" }));
    throw new Error(error.error || `Add torrent failed: ${response.status}`);
  }

  return response.json();
}

export function getTorrentStatus(infoHash: string) {
  return getJson<TorrentStatus>(
    `${API_BASE_URL}/streaming/stream/${infoHash}`
  );
}

export async function selectFile(
  infoHash: string,
  fileIndex: number,
  offset = 0,
  download = false
): Promise<SelectFileResponse> {
  const response = await fetch(
    `${API_BASE_URL}/streaming/stream/${infoHash}/select/${fileIndex}?offset=${offset}${download ? "&download=1" : ""}`,
    { method: "POST" }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Failed to select file" }));
    throw new Error(error.error || `Select file failed: ${response.status}`);
  }

  return response.json();
}

export interface RangeProgress {
  readyPieces: number;
  totalPieces: number;
}

export function getRangeProgress(
  infoHash: string,
  fileIndex: number,
  offset: number,
  length: number
) {
  return getJson<RangeProgress>(
    `${API_BASE_URL}/streaming/stream/${infoHash}/range/${fileIndex}?offset=${offset}&length=${length}`
  );
}

export interface AudioInfo {
  codecs: string[];
  labels: string[];
  supported: boolean;
}

export function getAudioInfo(infoHash: string, fileIndex: number) {
  return getJson<AudioInfo>(`${API_BASE_URL}/streaming/stream/${infoHash}/audio/${fileIndex}`);
}

export function getKnownAudio() {
  return getJson<Record<string, AudioInfo>>(`${API_BASE_URL}/streaming/audio-known`);
}

export function getDuration(infoHash: string, fileIndex: number) {
  return getJson<{ duration: number }>(
    `${API_BASE_URL}/streaming/stream/${infoHash}/duration/${fileIndex}`
  );
}

// Same file with audio converted to AAC on the server; add ?start=<seconds> to seek
export function getConvertedStreamUrl(infoHash: string, fileIndex: number): string {
  return `${API_BASE_URL}/streaming/stream/${infoHash}/converted/${fileIndex}`;
}

export function getStreamUrl(infoHash: string, fileIndex: number): string {
  return `${API_BASE_URL}/streaming/stream/${infoHash}/file/${fileIndex}`;
}

// === Search API ===

export async function searchMedia(
  query: string,
  page: number = 1,
  type: "movie" | "tv" | "multi" = "multi"
): Promise<PopularResponse> {
  const url = `${API_BASE_URL}/streaming/search?q=${encodeURIComponent(query)}&type=${type}&page=${page}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      const text = await response.text();
      console.error("[API] Error response:", text);
      throw new Error(`Search failed: ${response.status}`);
    }

    return response.json();
  } catch (err) {
    console.error("[API] Search error:", err);
    throw err;
  }
}
