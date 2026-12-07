import type { DubVoice } from './dub-voices';

export type ThemeMode = 'light' | 'dark' | 'system';
export type Locale = 'vi' | 'en';
export type MediaKind = 'video' | 'audio' | 'youtube';

export interface MediaItem {
  id: string;
  title: string;
  source: string;
  kind: MediaKind;
  path?: string;
  url?: string;
  thumbnail?: string;
  durationMs?: number;
  createdAt: string;
  favorite: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  locale: Locale;
  volume: number;
  rememberPlayback: boolean;
  blockAds: boolean;
  defaultDubVoice: DubVoice;
  downloadFolder: string | null;
  defaultSearch: string;
}

export interface AppSnapshot {
  items: MediaItem[];
  recent: MediaItem[];
  favorites: MediaItem[];
  settings: AppSettings;
}

export interface YouTubePage {
  input: string;
  revision: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface YouTubeWatch { url: string; title?: string }

export interface CollectionFolder { id: string; parentId: string | null; name: string }
export interface PlaylistEntry { id: string; mediaId: string; name: string | null }
export interface CollectionPlaylist {
  id: string;
  folderId: string | null;
  name: string;
  entries: PlaylistEntry[];
}
export interface Collections { folders: CollectionFolder[]; playlists: CollectionPlaylist[] }

export type CollectionCommand =
  | { kind: 'folder.save'; id?: string; parentId: string | null; name: string }
  | { kind: 'folder.delete'; id: string }
  | { kind: 'playlist.save'; id?: string; folderId: string | null; name: string }
  | { kind: 'playlist.delete'; id: string }
  | { kind: 'entry.add'; playlistId: string; mediaId: string }
  | { kind: 'entry.rename'; id: string; name: string }
  | { kind: 'entry.delete'; id: string }
  | { kind: 'entry.move'; id: string; direction: 'up' | 'down' };

export interface DownloadJob {
  id: string;
  name: string;
  state: 'downloading' | 'completed' | 'failed' | 'canceled';
  bytes: number;
  total: number | null;
  /** YouTube (yt-dlp) jobs report progress as a 0–100 percentage instead of bytes. */
  percent?: number;
  source?: 'http' | 'youtube';
  step?: string;
  error?: string;
}

export type DubInput = 'subtitles' | 'video';
export type DubOutput = 'audio' | 'subtitles' | 'video';
export interface DubFile { id: string; name: string }
export interface DubRequest { subtitlesId: string; videoId?: string; language: 'en' | 'vi'; voiceId: DubVoice }
export interface DubJob {
  id: string;
  name: string;
  voiceId?: DubVoice;
  stage: 'preparing' | 'translating' | 'synthesizing' | 'mixing' | 'completed' | 'failed' | 'canceled';
  progress: number;
  warnings?: number;
  error?: string;
  audioUrl?: string;
  videoUrl?: string;
}
export interface DubSnapshot { ready: boolean; supported: boolean; jobs: DubJob[] }

export interface LicenseStatus {
  active: boolean;
  message: string;
  requestCode: string;
  licensedTo?: string;
  plan?: string;
  expiresAt?: string | null;
  daysRemaining?: number;
}

export interface MediaFlowApi {
  getLicenseStatus(): Promise<LicenseStatus>;
  activateLicense(key: string): Promise<LicenseStatus>;
  copyLicenseRequest(): Promise<void>;
  platform: string;
  getSnapshot(): Promise<AppSnapshot>;
  openMedia(): Promise<MediaItem[]>;
  addYouTube(url: string, title?: string): Promise<MediaItem>;
  toggleFavorite(id: string): Promise<boolean>;
  recordPlayback(id: string): Promise<void>;
  updateSettings(settings: Partial<AppSettings>): Promise<AppSettings>;
  removeMedia(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  showYouTube(page: YouTubePage | null): Promise<void>;
  setYouTubeCovered(covered: boolean): Promise<void>;
  onYouTubeError(callback: () => void): () => void;
  onYouTubeWatch(callback: (watch: YouTubeWatch | null) => void): () => void;
  saveWatchingVideo(playlistId: string, expectedUrl: string): Promise<Collections>;
  getCollections(): Promise<Collections>;
  changeCollection(command: CollectionCommand): Promise<Collections>;
  startDownload(url: string, kind: 'audio' | 'video', authorized: boolean): Promise<DownloadJob | null>;
  startYouTubeDownload(url: string, kind: 'audio' | 'video'): Promise<DownloadJob | null>;
  updateYouTubeTool(): Promise<string>;
  installFfmpeg(): Promise<string>;
  listDownloads(): Promise<DownloadJob[]>;
  cancelDownload(id: string): Promise<void>;
  revealDownload(id: string): Promise<void>;
  chooseDownloadFolder(): Promise<string | null>;
  getDownloadFolder(): Promise<string>;
  chooseDubFile(kind: DubInput): Promise<DubFile | null>;
  getDubbing(): Promise<DubSnapshot>;
  startDub(request: DubRequest): Promise<void>;
  cancelDub(id: string): Promise<void>;
  exportDub(id: string, output: DubOutput): Promise<boolean>;
  window: {
    minimize(): Promise<void>;
    maximize(): Promise<boolean>;
    close(): Promise<void>;
  };
}
