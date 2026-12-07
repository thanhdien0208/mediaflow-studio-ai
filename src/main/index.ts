import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import { realpath } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { MediaStore } from './store';
import { YouTubeView } from './youtube-view';
import { collectionCommand } from './collections';
import { Downloads, validateDownloadUrl } from './downloads';
import { YouTubeDownloads } from './youtube-download';
import { Dubbing } from './dubbing';
import { buildMachineRequest, evaluateLicense, MAX_LICENSE_LENGTH, readMachineHash } from './license';
import type { LicenseStatus } from '../shared/types';
import { dubVoices, type DubVoice } from '../shared/dub-voices';

let mainWindow: BrowserWindow | null = null;
let store: MediaStore | null = null;
let youtube: YouTubeView | null = null;
const downloads = new Downloads();
let youtubeDownloads: YouTubeDownloads | null = null;
const dubbing = new Dubbing();
let machine: { hash: string; requestCode: string } | undefined;
const rendererPath = join(__dirname, '../../dist/index.html');
const rendererUrl = process.env.VITE_DEV_SERVER_URL
  ? new URL(process.env.VITE_DEV_SERVER_URL).href
  : pathToFileURL(rendererPath).href;

const youtubePageSchema = z.object({
  input: z.string().max(2048),
  revision: z.number().int().nonnegative(),
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
}).strict().nullable();

const settingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  locale: z.enum(['vi', 'en']).optional(),
  volume: z.number().min(0).max(1).optional(),
  rememberPlayback: z.boolean().optional(),
  blockAds: z.boolean().optional(),
  defaultDubVoice: z.custom<DubVoice>((value) => typeof value === 'string' && Object.hasOwn(dubVoices, value)).optional(),
  downloadFolder: z.string().max(4096).nullable().optional(),
  defaultSearch: z.string().trim().max(200).optional(),
}).strict();

function defaultDownloadFolder(): string {
  const saved = store?.getSettings().downloadFolder;
  return saved && saved.trim() ? saved : join(app.getPath('videos'), 'MediaFlow');
}

async function withAbort<T>(action: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Vượt quá thời gian cho phép.')), timeoutMs);
  try { return await action(controller.signal); }
  finally { clearTimeout(timer); }
}

function licenseStatus(): LicenseStatus {
  if (!machine) return { active: false, requestCode: '', message: 'Không đọc được mã thiết bị. Hãy mở lại ứng dụng hoặc liên hệ hỗ trợ.' };
  return evaluateLicense(store!.getLicense(), machine.hash, machine.requestCode);
}

function requireLicense() {
  const status = licenseStatus();
  if (status.active) return;
  youtube?.close();
  throw new Error(status.message);
}

function checkedSender(event: Electron.IpcMainInvokeEvent, allowUnlicensed = false) {
  const sender = event.senderFrame;
  const url = sender?.url ?? '';
  if (event.sender !== mainWindow?.webContents || !sender || sender.parent || url !== rendererUrl) {
    throw new Error('Nguồn IPC không được phép.');
  }
  if (!allowUnlicensed) requireLicense();
}

function registerIpc() {
  ipcMain.handle('license:status', (event) => {
    checkedSender(event, true);
    const status = licenseStatus();
    if (!status.active) youtube?.close();
    return status;
  });
  ipcMain.handle('license:activate', (event, input: unknown) => {
    checkedSender(event, true);
    if (!machine) throw new Error(licenseStatus().message);
    const text = z.string().max(MAX_LICENSE_LENGTH).parse(input).trim();
    const status = evaluateLicense(text, machine.hash, machine.requestCode);
    if (!status.active) throw new Error(status.message);
    store!.saveLicense(text);
    return status;
  });
  ipcMain.handle('license:copy-request', (event) => {
    checkedSender(event, true);
    if (!machine) throw new Error(licenseStatus().message);
    clipboard.writeText(machine.requestCode);
  });
  ipcMain.handle('dubbing:snapshot', (event) => { checkedSender(event); return dubbing.snapshot(); });
  ipcMain.handle('dubbing:choose', (event, kind: unknown) => {
    checkedSender(event);
    return dubbing.choose(mainWindow!, z.enum(['subtitles', 'video']).parse(kind));
  });
  ipcMain.handle('dubbing:start', (event, value: unknown) => {
    checkedSender(event);
    return dubbing.start(z.object({
      subtitlesId: z.string().uuid(), videoId: z.string().uuid().optional(), language: z.enum(['en', 'vi']),
      voiceId: z.custom<DubVoice>((value) => typeof value === 'string' && Object.hasOwn(dubVoices, value)),
    }).strict().parse(value));
  });
  ipcMain.handle('dubbing:cancel', (event, id: unknown) => {
    checkedSender(event);
    dubbing.cancel(z.string().uuid().parse(id));
  });
  ipcMain.handle('dubbing:export', (event, id: unknown, output: unknown) => {
    checkedSender(event);
    return dubbing.export(mainWindow!, z.string().uuid().parse(id), z.enum(['audio', 'subtitles', 'video']).parse(output));
  });
  ipcMain.handle('collections:list', (event) => { checkedSender(event); return store!.collections.list(); });
  ipcMain.handle('collections:change', (event, command: unknown) => {
    checkedSender(event);
    return store!.collections.change(collectionCommand.parse(command));
  });
  ipcMain.handle('downloads:start', async (event, input: unknown) => {
    checkedSender(event);
    const { url, kind } = z.object({
      url: z.string().trim().max(4096), kind: z.enum(['audio', 'video']), authorized: z.literal(true),
    }).strict().parse(input);
    const source = validateDownloadUrl(url);
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Chọn thư mục lưu media',
      defaultPath: app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const folder = await realpath(result.filePaths[0]);
    requireLicense();
    return downloads.start(source, kind, folder);
  });
  ipcMain.handle('youtube-download:start', async (event, input: unknown) => {
    checkedSender(event);
    const { url, kind } = z.object({
      url: z.string().trim().max(2048), kind: z.enum(['audio', 'video']),
    }).strict().parse(input);
    const yt = youtubeDownloads!;
    if (!await yt.toolInstalled()) {
      const consent = await dialog.showMessageBox(mainWindow!, {
        type: 'warning',
        buttons: ['Hủy', 'Đồng ý và tải công cụ'],
        defaultId: 1,
        cancelId: 0,
        title: 'Tải công cụ yt-dlp',
        message: 'Lần đầu tải video cần cài công cụ mã nguồn mở yt-dlp.',
        detail: 'MediaFlow sẽ tải yt-dlp từ trang phát hành chính thức và kiểm tra mã SHA-256. '
          + 'Bạn chịu trách nhiệm chỉ tải nội dung mình có quyền tải; việc tải video từ YouTube có thể trái điều khoản của YouTube và luật bản quyền.',
      });
      if (consent.response !== 1) return null;
    }
    const folder = await realpath(defaultDownloadFolder()).catch(() => defaultDownloadFolder());
    requireLicense();
    return yt.start(url, kind, folder);
  });
  ipcMain.handle('youtube-download:update', (event) => { checkedSender(event); return withAbort((signal) => youtubeDownloads!.updateTool(signal), 3 * 60 * 1000); });
  ipcMain.handle('youtube-download:ffmpeg', (event) => { checkedSender(event); return withAbort((signal) => youtubeDownloads!.ensureFfmpeg(signal), 10 * 60 * 1000); });
  ipcMain.handle('downloads:list', (event) => { checkedSender(event); return [...youtubeDownloads!.list(), ...downloads.list()]; });
  ipcMain.handle('downloads:cancel', (event, id: unknown) => {
    checkedSender(event);
    const value = z.string().uuid().parse(id);
    downloads.cancel(value);
    youtubeDownloads!.cancel(value);
  });
  ipcMain.handle('downloads:reveal', (event, id: unknown) => {
    checkedSender(event);
    const value = z.string().uuid().parse(id);
    const path = downloads.filePath(value) ?? youtubeDownloads!.filePath(value);
    if (path) shell.showItemInFolder(path);
  });
  ipcMain.handle('downloads:folder', (event) => { checkedSender(event); return defaultDownloadFolder(); });
  ipcMain.handle('downloads:choose-folder', async (event) => {
    checkedSender(event);
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Chọn thư mục lưu mặc định',
      defaultPath: defaultDownloadFolder(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const folder = await realpath(result.filePaths[0]);
    requireLicense();
    store!.updateSettings({ downloadFolder: folder });
    return folder;
  });
  ipcMain.handle('youtube:show', (event, value: unknown) => {
    checkedSender(event, value === null);
    youtube?.show(youtubePageSchema.parse(value));
  });
  ipcMain.handle('youtube:covered', (event, value: unknown) => {
    checkedSender(event, value === false);
    youtube?.setCovered(z.boolean().parse(value));
  });
  ipcMain.handle('youtube:save-watching', (event, playlistId: unknown, expectedUrl: unknown) => {
    checkedSender(event);
    const id = z.string().uuid().parse(playlistId);
    const watch = youtube?.getWatching();
    if (!watch || watch.url !== expectedUrl) throw new Error('Video đang xem đã thay đổi. Hãy thử lại.');
    const collections = store!.collections;
    const playlist = collections.list().playlists.find((item) => item.id === id);
    if (!playlist) throw new Error('Không tìm thấy playlist đã chọn.');
    const media = store!.addYouTube(watch.url, watch.title);
    return collections.change({ kind: 'entry.add', playlistId: id, mediaId: media.id });
  });
  ipcMain.handle('app:snapshot', (event) => { checkedSender(event); return store!.getSnapshot(); });
  ipcMain.handle('media:open', async (event) => {
    checkedSender(event);
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Chọn video hoặc âm thanh',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Media', extensions: ['mp4', 'mkv', 'webm', 'mov', 'mp3', 'wav', 'flac', 'm4a', 'ogg', 'opus'] },
        { name: 'Tất cả tệp', extensions: ['*'] },
      ],
    });
    if (result.canceled) return [];
    requireLicense();
    return store!.addLocalFiles(result.filePaths);
  });
  ipcMain.handle('media:youtube', (event, url: unknown, title: unknown) => {
    checkedSender(event);
    return store!.addYouTube(
      z.string().url().max(2048).parse(url),
      z.string().trim().max(220).optional().parse(title ?? undefined),
    );
  });
  ipcMain.handle('media:favorite', (event, id: unknown) => {
    checkedSender(event);
    return store!.toggleFavorite(z.string().uuid().parse(id));
  });
  ipcMain.handle('media:played', (event, id: unknown) => {
    checkedSender(event);
    store!.recordPlayback(z.string().uuid().parse(id));
  });
  ipcMain.handle('media:remove', (event, id: unknown) => {
    checkedSender(event);
    store!.removeMedia(z.string().uuid().parse(id));
  });
  ipcMain.handle('settings:update', (event, patch: unknown) => {
    checkedSender(event);
    const settings = store!.updateSettings(settingsSchema.parse(patch));
    youtube?.setBlockAds(settings.blockAds);
    return settings;
  });
  ipcMain.handle('external:open', async (event, value: unknown) => {
    checkedSender(event);
    const url = new URL(z.string().url().max(2048).parse(value));
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Giao thức không được hỗ trợ.');
    await shell.openExternal(url.href);
  });
  ipcMain.handle('window:minimize', (event) => { checkedSender(event, true); mainWindow?.minimize(); });
  ipcMain.handle('window:maximize', (event) => {
    checkedSender(event, true);
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', (event) => { checkedSender(event, true); mainWindow?.close(); });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: '#0B1120',
    title: 'MediaFlow Studio AI',
    icon: join(__dirname, '../../resources/icon.png'),
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== rendererUrl) event.preventDefault();
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

  const window = mainWindow;
  const view = new YouTubeView(window);
  view.setBlockAds(store?.getSettings().blockAds ?? true);
  youtube = view;
  window.on('resize', () => view.resize());
  window.on('closed', () => { view.close(); youtube = null; mainWindow = null; });
  window.once('ready-to-show', () => window.show());
  if (process.env.VITE_DEV_SERVER_URL) await window.loadURL(rendererUrl);
  else await window.loadFile(rendererPath);
}

app.whenReady().then(async () => {
  app.setAppUserModelId('vn.diennt.mediaflowstudio');
  store = new MediaStore(join(app.getPath('userData'), 'mediaflow.sqlite'));
  try {
    const hash = readMachineHash();
    machine = { hash, requestCode: buildMachineRequest(hash, app.getVersion()) };
  } catch {
    console.warn('Không đọc được mã định danh thiết bị để kiểm tra bản quyền.');
  }
  youtubeDownloads = new YouTubeDownloads(join(app.getPath('userData'), 'tools'));
  registerIpc();
  await createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', (event) => {
  const runningDub = dubbing.stop();
  if (runningDub) {
    event.preventDefault();
    void runningDub.then(() => app.quit());
    return;
  }
  downloads.stop();
  youtubeDownloads?.stop();
  store?.close();
  store = null;
});
