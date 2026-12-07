import { contextBridge, ipcRenderer } from 'electron';
import type { AppSettings, MediaFlowApi, YouTubeWatch } from '../shared/types';

const api: MediaFlowApi = {
  platform: process.platform,
  getLicenseStatus: () => ipcRenderer.invoke('license:status'),
  activateLicense: (key) => ipcRenderer.invoke('license:activate', key),
  copyLicenseRequest: () => ipcRenderer.invoke('license:copy-request'),
  getSnapshot: () => ipcRenderer.invoke('app:snapshot'),
  openMedia: () => ipcRenderer.invoke('media:open'),
  addYouTube: (url, title) => ipcRenderer.invoke('media:youtube', url, title),
  toggleFavorite: (id) => ipcRenderer.invoke('media:favorite', id),
  recordPlayback: (id) => ipcRenderer.invoke('media:played', id),
  updateSettings: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', settings),
  removeMedia: (id) => ipcRenderer.invoke('media:remove', id),
  openExternal: (url) => ipcRenderer.invoke('external:open', url),
  showYouTube: (page) => ipcRenderer.invoke('youtube:show', page),
  setYouTubeCovered: (covered) => ipcRenderer.invoke('youtube:covered', covered),
  saveWatchingVideo: (playlistId, expectedUrl) => ipcRenderer.invoke('youtube:save-watching', playlistId, expectedUrl),
  onYouTubeWatch: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, watch: YouTubeWatch | null) => callback(watch);
    ipcRenderer.on('youtube:watch', listener);
    return () => ipcRenderer.removeListener('youtube:watch', listener);
  },
  getCollections: () => ipcRenderer.invoke('collections:list'),
  changeCollection: (command) => ipcRenderer.invoke('collections:change', command),
  startDownload: (url, kind, authorized) => ipcRenderer.invoke('downloads:start', { url, kind, authorized }),
  startYouTubeDownload: (url, kind) => ipcRenderer.invoke('youtube-download:start', { url, kind }),
  updateYouTubeTool: () => ipcRenderer.invoke('youtube-download:update'),
  installFfmpeg: () => ipcRenderer.invoke('youtube-download:ffmpeg'),
  listDownloads: () => ipcRenderer.invoke('downloads:list'),
  cancelDownload: (id) => ipcRenderer.invoke('downloads:cancel', id),
  revealDownload: (id) => ipcRenderer.invoke('downloads:reveal', id),
  chooseDownloadFolder: () => ipcRenderer.invoke('downloads:choose-folder'),
  getDownloadFolder: () => ipcRenderer.invoke('downloads:folder'),
  getDubbing: () => ipcRenderer.invoke('dubbing:snapshot'),
  chooseDubFile: (kind) => ipcRenderer.invoke('dubbing:choose', kind),
  startDub: (request) => ipcRenderer.invoke('dubbing:start', request),
  cancelDub: (id) => ipcRenderer.invoke('dubbing:cancel', id),
  exportDub: (id, output) => ipcRenderer.invoke('dubbing:export', id, output),
  onYouTubeError: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('youtube:error', listener);
    return () => ipcRenderer.removeListener('youtube:error', listener);
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
};

contextBridge.exposeInMainWorld('mediaflow', api);
