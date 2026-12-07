import { app, shell, WebContentsView, type BrowserWindow } from 'electron';
import type { YouTubePage, YouTubeWatch } from '../shared/types';
import { getYouTubeId, youtubePageUrl } from '../shared/youtube';

const YOUTUBE_HOSTS = ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'consent.youtube.com'];
// Các host đăng nhập/đồng ý của Google — cần cho phép để đăng nhập tài khoản YouTube
// ngay trong ứng dụng (nút Sign in điều hướng sang accounts.google.com).
const GOOGLE_AUTH_HOSTS = ['accounts.google.com', 'accounts.youtube.com', 'consent.google.com', 'gds.google.com'];

function matchesHost(url: string, hosts: string[]): boolean {
  const parsed = URL.parse(url);
  return parsed !== null && parsed.protocol === 'https:' && !parsed.port && hosts.includes(parsed.hostname);
}

function isYouTube(url: string): boolean {
  return matchesHost(url, YOUTUBE_HOSTS);
}

// Điều hướng được phép bên trong view: YouTube và các bước đăng nhập Google.
function isAllowed(url: string): boolean {
  return matchesHost(url, YOUTUBE_HOSTS) || matchesHost(url, GOOGLE_AUTH_HOSTS);
}

function openExternally(url: string) {
  const parsed = URL.parse(url);
  if (parsed?.protocol === 'https:' || parsed?.protocol === 'http:') {
    void shell.openExternal(url).catch(() => {});
  }
}

// Request tới các dịch vụ quảng cáo/tracking được hủy khi bật chặn quảng cáo.
// KHÔNG chặn *.googlevideo.com (vừa phát video thật vừa phát ad) để không hỏng playback —
// ad trong luồng được xử lý bằng script bỏ qua phía dưới.
const AD_URL_PATTERNS = [
  '*://*.doubleclick.net/*',
  '*://*.googlesyndication.com/*',
  '*://*.googleadservices.com/*',
  '*://*.google-analytics.com/*',
  '*://*.youtube.com/pagead/*',
  '*://*.youtube.com/ptracking*',
  '*://*.youtube.com/api/stats/ads*',
  '*://*.youtube.com/api/stats/qoe*',
  '*://*.youtube.com/get_midroll_info*',
  '*://*.youtube.com/youtubei/v1/player/ad_break*',
];

// Ẩn các khối quảng cáo tĩnh (banner, masthead, ô quảng cáo trong feed).
const AD_CSS = [
  '#masthead-ad', '#player-ads', 'ytd-ad-slot-renderer', 'ytd-display-ad-renderer',
  'ytd-promoted-sparkles-web-renderer', 'ytd-in-feed-ad-layout-renderer',
  'ytd-companion-slot-renderer', '.ytp-ad-module', '.ytp-ad-overlay-container',
  'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
].join(',') + '{display:none !important;}';

// Chạy trong trang YouTube: tự bấm Skip, tua hết đoạn ad và tắt tiếng đoạn ad. Idempotent.
const AD_SCRIPT = `(() => {
  if (window.__mfAdblock) return; window.__mfAdblock = true;
  let mutedByUs = false;
  const skip = () => {
    try {
      const player = document.getElementById('movie_player');
      const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
      if (!player || !video) return;
      if (player.classList.contains('ad-showing')) {
        const btn = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button, .ytp-ad-skip-button-container button');
        if (btn) { btn.click(); }
        else {
          if (isFinite(video.duration) && video.duration > 0) video.currentTime = video.duration;
          if (!video.muted) { video.muted = true; mutedByUs = true; }
        }
        const close = document.querySelector('.ytp-ad-overlay-close-button, .ytp-ad-overlay-close-container button');
        if (close) close.click();
      } else if (mutedByUs) { video.muted = false; mutedByUs = false; }
    } catch (e) { /* bỏ qua, thử lại lần sau */ }
  };
  const observer = new MutationObserver(skip);
  const start = () => {
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    setInterval(skip, 800);
    skip();
  };
  if (document.documentElement) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();`;

export class YouTubeView {
  private view?: WebContentsView;
  private page?: YouTubePage;
  private fullScreen = false;
  private covered = false;
  private watch: YouTubeWatch | null = null;
  private blockAds = true;

  constructor(private readonly window: BrowserWindow) {}

  getWatching() { return this.watch; }

  setCovered(covered: boolean) {
    this.covered = covered;
    this.view?.setVisible(!covered);
  }

  setBlockAds(enabled: boolean) {
    if (this.blockAds === enabled) return;
    this.blockAds = enabled;
    // Tải lại trang đang mở để áp dụng (hoặc gỡ) chặn quảng cáo ngay.
    if (this.view && !this.view.webContents.isDestroyed()) this.view.webContents.reload();
  }

  private applyAdblock(contents: Electron.WebContents) {
    if (!this.blockAds || contents.isDestroyed()) return;
    void contents.insertCSS(AD_CSS).catch(() => {});
    void contents.executeJavaScript(AD_SCRIPT, true).catch(() => {});
  }

  private publish(url?: string, title?: string) {
    const id = url && getYouTubeId(url);
    const name = title?.replace(/\s*[-–]\s*YouTube\s*$/i, '').trim().slice(0, 220);
    const watch: YouTubeWatch | null = id ? {
      url: `https://www.youtube.com/watch?v=${id}`,
      title: name && name !== 'YouTube' ? name : undefined,
    } : null;
    if (watch?.url === this.watch?.url && watch?.title === this.watch?.title) return;
    this.watch = watch;
    if (!this.window.isDestroyed() && !this.window.webContents.isDestroyed()) {
      this.window.webContents.send('youtube:watch', watch);
    }
  }

  show(page: YouTubePage | null) {
    if (!page) {
      this.close();
      return;
    }

    const needsNavigation = this.page?.revision !== page.revision || this.page.input !== page.input;
    this.page = page;
    const view = this.view ?? this.create();
    view.setVisible(!this.covered);
    this.resize();
    if (needsNavigation) {
      void view.webContents.loadURL(youtubePageUrl(page.input)).catch(() => {});
    }
  }

  resize() {
    if (!this.view || !this.page) return;
    const [width, height] = this.window.getContentSize();
    if (this.fullScreen) {
      this.view.setBounds({ x: 0, y: 0, width, height });
      return;
    }
    const { x, y } = this.page;
    this.view.setBounds({
      x, y,
      width: Math.max(0, Math.min(this.page.width, width - x)),
      height: Math.max(0, Math.min(this.page.height, height - y)),
    });
  }

  close() {
    const view = this.view;
    this.view = undefined;
    this.page = undefined;
    this.fullScreen = false;
    this.publish();
    if (!view) return;
    if (!this.window.isDestroyed()) this.window.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
  }

  private create() {
    const view = new WebContentsView({
      webPreferences: {
        partition: 'persist:mediaflow-youtube',
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    });
    const contents = view.webContents;
    // Giả lập trình duyệt Chrome thật để Google không chặn đăng nhập với thông báo
    // "trình duyệt/ứng dụng này có thể không an toàn":
    //  (1) User-Agent: bỏ token Electron và tên ứng dụng.
    //  (2) Client Hints (Sec-CH-UA): thay thương hiệu "Electron" bằng "Google Chrome",
    //      vì Google đọc cả header này để nhận diện app nhúng.
    const appToken = app.getName().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const userAgent = contents.getUserAgent()
      .replace(/\sElectron\/\S+/i, '')
      .replace(new RegExp(`\\s${appToken}\\/\\S+`, 'i'), '');
    contents.setUserAgent(userAgent);
    const chromeMajor = process.versions.chrome.split('.')[0];
    const contentsSession = contents.session;
    contentsSession.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = details.requestHeaders;
      headers['User-Agent'] = userAgent;
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === 'sec-ch-ua' || lower === 'sec-ch-ua-full-version-list') {
          headers[key] = headers[key].replace(/"Electron";v="[^"]*"/i, `"Google Chrome";v="${chromeMajor}"`);
        }
      }
      callback({ requestHeaders: headers });
    });
    // Chỉ cho phép quyền toàn màn hình (nút phóng to của trình phát YouTube); từ chối mọi quyền khác.
    contentsSession.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'fullscreen'));
    contentsSession.setPermissionCheckHandler((_contents, permission) => permission === 'fullscreen');
    contentsSession.on('will-download', preventDownload);
    contentsSession.webRequest.onBeforeRequest({ urls: AD_URL_PATTERNS }, (_details, callback) => {
      callback({ cancel: this.blockAds });
    });
    contents.once('destroyed', () => {
      contentsSession.removeListener('will-download', preventDownload);
    });
    contents.setWindowOpenHandler(({ url }) => {
      // Popup đăng nhập/đồng ý của Google (và điều hướng YouTube) mở ngay trong view;
      // mọi liên kết khác mở ở trình duyệt ngoài.
      if (isAllowed(url)) void contents.loadURL(url).catch(() => {});
      else openExternally(url);
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event) => {
      if (!isAllowed(event.url)) {
        event.preventDefault();
        openExternally(event.url);
      }
    });
    contents.on('will-redirect', (event) => {
      if (event.isMainFrame && !isAllowed(event.url)) {
        event.preventDefault();
        fail();
      }
    });
    const fail = () => {
      if (this.view !== view || this.window.isDestroyed()) return;
      this.publish();
      view.setVisible(false);
      this.window.webContents.send('youtube:error');
    };
    contents.on('did-start-navigation', (event) => {
      if (event.isMainFrame && !event.isSameDocument) {
        this.publish();
        view.setVisible(true);
      }
    });
    contents.on('dom-ready', () => {
      if (this.view === view && isYouTube(contents.getURL())) this.applyAdblock(contents);
    });
    contents.on('did-navigate', (_event, url) => {
      if (this.view === view) this.publish(url);
    });
    contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (this.view === view && isMainFrame && getYouTubeId(url) !== getYouTubeId(this.watch?.url ?? '')) {
        this.publish(url);
      }
    });
    contents.on('page-title-updated', (_event, title) => {
      if (this.view === view) this.publish(contents.getURL(), title);
    });
    contents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
      if (mainFrame && code !== -3) fail();
    });
    contents.on('render-process-gone', fail);
    contents.on('enter-html-full-screen', () => {
      this.fullScreen = true;
      if (!this.window.isDestroyed() && !this.window.isFullScreen()) this.window.setFullScreen(true);
      this.resize();
    });
    contents.on('leave-html-full-screen', () => {
      this.fullScreen = false;
      if (!this.window.isDestroyed() && this.window.isFullScreen()) this.window.setFullScreen(false);
      this.resize();
    });
    this.view = view;
    this.window.contentView.addChildView(view);
    return view;
  }
}

function preventDownload(event: Electron.Event) {
  event.preventDefault();
}
