import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type React from 'react';
import {
  ArrowLeft, Check, ChevronRight, CircleHelp, Download,
  FileAudio, FileVideo, FolderOpen, FolderPlus, Heart, History, Home, Languages, Library, ListMusic,
  Maximize2, Minimize2, Moon, MoreHorizontal, Music2, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, Repeat2,
  RefreshCw, Search, Settings, SkipBack, SkipForward, SlidersHorizontal, Sparkles, Square,
  Sun, Trash2, Upload, Volume2, WandSparkles, X, Youtube,
} from 'lucide-react';
import type { LicenseStatus, MediaItem, ThemeMode, YouTubeWatch } from '../shared/types';
import { dubVoices, type DubVoice } from '../shared/dub-voices';
import { getYouTubeId, youtubeBrowsingUrl, youtubeEmbedUrl } from '../shared/youtube';
import { useAppStore } from './store';
import { YouTubeHome } from './YouTubeHome';
import { YouTubeTools } from './YouTubeTools';
import { YouTubePanel } from './YouTubePanel';
import { CollectionsPage } from './CollectionsPage';
import { DownloadsPage } from './DownloadsPage';
import { DubbingPage } from './DubbingPage';
import { LicenseForm } from './LicenseForm';
import { BonusButton } from './BonusButton';
import { version } from '../../package.json';

type Page = 'home' | 'search' | 'watch' | 'music' | 'history' | 'downloads' | 'dubbing' | 'library' | 'collections' | 'favorites' | 'settings';

const nav: Array<{ id: Page; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'search', label: 'Tìm thư viện', icon: Search },
  { id: 'music', label: 'Âm nhạc', icon: Music2 },
  { id: 'history', label: 'Lịch sử', icon: History },
  { id: 'downloads', label: 'Tải xuống', icon: Download },
  { id: 'dubbing', label: 'AI Dubbing', icon: Languages },
];

const pageNames: Record<Page, string> = {
  home: 'YouTube', search: 'Tìm thư viện', watch: 'Trình phát', music: 'Âm nhạc', history: 'Lịch sử',
  downloads: 'Tải xuống', dubbing: 'AI Dubbing', library: 'Thư viện', collections: 'Thư mục & playlist', favorites: 'Yêu thích', settings: 'Cài đặt',
};

function Logo({ small = false }: { small?: boolean }) {
  return <div className={`logo ${small ? 'logo-small' : ''}`}><img src="./brand/mediaflow-logo.png" alt="" /><span>MediaFlow <b>AI</b></span></div>;
}

function WindowControls() {
  if (window.mediaflow.platform === 'darwin') return null;
  return <div className="window-controls">
    <button aria-label="Thu nhỏ" onClick={() => void window.mediaflow.window.minimize()}><Minimize2 /></button>
    <button aria-label="Phóng to" onClick={() => void window.mediaflow.window.maximize()}><Square /></button>
    <button className="window-close" aria-label="Đóng" onClick={() => void window.mediaflow.window.close()}><X /></button>
  </div>;
}

function Sidebar({ page, setPage, collapsed }: {
  page: Page;
  setPage: (page: Page) => void;
  collapsed: boolean;
}) {
  return <aside className="sidebar">
    <div className="brand-row"><Logo /></div>
    <div className="sidebar-navigation" id="sidebar-navigation">
    <nav className="main-nav" aria-label="Điều hướng chính">
      {nav.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'active' : ''} aria-label={label} title={collapsed ? label : undefined} onClick={() => setPage(id)}><Icon /><span>{label}</span></button>)}
    </nav>
    <div className="nav-section">
      <div className="nav-heading"><span>Thư viện</span><button aria-label="Thêm media" onClick={() => void useAppStore.getState().addLocal()}><Plus /></button></div>
      <button className={page === 'library' ? 'library-link active' : 'library-link'} aria-label="Tất cả media" title={collapsed ? 'Tất cả media' : undefined} onClick={() => setPage('library')}><Library /><span>Tất cả media</span></button>
      <button className={page === 'collections' ? 'library-link active' : 'library-link'} aria-label="Thư mục và playlist" title={collapsed ? 'Thư mục và playlist' : undefined} onClick={() => setPage('collections')}><ListMusic /><span>Thư mục &amp; playlist</span></button>
      <button className={page === 'favorites' ? 'library-link active' : 'library-link'} aria-label="Yêu thích" title={collapsed ? 'Yêu thích' : undefined} onClick={() => setPage('favorites')}><Heart /><span>Yêu thích</span></button>
    </div>
    <div className="sidebar-bottom">
      <button className={page === 'settings' ? 'library-link active' : 'library-link'} aria-label="Cài đặt" title={collapsed ? 'Cài đặt' : undefined} onClick={() => setPage('settings')}><Settings /><span>Cài đặt</span></button>
      <div className="copyright">Phần mềm được phát triển bởi<br /><strong>ĐiềnNT</strong> · 0933934123</div>
    </div>
    </div>
  </aside>;
}

function Header({ page, onSearch, sidebarCollapsed, toggleSidebar }: {
  page: Page;
  onSearch: (text: string) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}) {
  const [query, setQuery] = useState('');
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const submit = (event: FormEvent) => { event.preventDefault(); if (query.trim()) onSearch(query.trim()); };
  const nextTheme: Record<ThemeMode, ThemeMode> = { system: 'dark', dark: 'light', light: 'system' };
  const toggleLabel = sidebarCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar';
  const ToggleIcon = sidebarCollapsed ? PanelLeftOpen : PanelLeftClose;
  return <header className="topbar">
    <div className="page-crumb">
      <button className="sidebar-toggle" type="button" aria-label={toggleLabel} title={toggleLabel}
        aria-expanded={!sidebarCollapsed} aria-controls="sidebar-navigation" onClick={toggleSidebar}>
        <ToggleIcon aria-hidden="true" />
      </button>
      <span>{pageNames[page]}</span>
    </div>
    <form className="search-box" onSubmit={submit}>
      <Search /><input value={query} onChange={(e) => setQuery(e.target.value)} maxLength={2048} placeholder={page === 'search' ? 'Tìm trong thư viện hoặc dán liên kết YouTube' : 'Tìm trên YouTube hoặc dán liên kết'} aria-label="Tìm kiếm" />
      {query && <button type="button" onClick={() => setQuery('')} aria-label="Xóa tìm kiếm"><X /></button>}
      <kbd>Enter</kbd>
    </form>
    <div className="top-actions">
      <BonusButton />
      <button className="icon-button" aria-label="Đổi giao diện" title={`Giao diện: ${settings.theme}`} onClick={() => void updateSettings({ theme: nextTheme[settings.theme] })}>
        {settings.theme === 'light' ? <Sun /> : <Moon />}
      </button>
    </div>
    <WindowControls />
  </header>;
}

function MediaArtwork({ item, large = false }: { item: MediaItem; large?: boolean }) {
  if (item.thumbnail) return <img className={large ? 'artwork large' : 'artwork'} src={item.thumbnail} alt="" />;
  return <div className={`artwork placeholder ${large ? 'large' : ''}`}>{item.kind === 'audio' ? <FileAudio /> : <FileVideo />}</div>;
}

function MediaCard({ item }: { item: MediaItem }) {
  const play = useAppStore((s) => s.play);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  return <article className="media-card" onDoubleClick={() => play(item)}>
    <div className="card-art"><MediaArtwork item={item} /><button className="play-fab" aria-label={`Phát ${item.title}`} onClick={() => play(item)}><Play fill="currentColor" /></button></div>
    <div className="card-copy"><h3 title={item.title}>{item.title}</h3><p>{item.source} · {item.kind === 'audio' ? 'Âm thanh' : 'Video'}</p></div>
    <button className={`heart-button ${item.favorite ? 'selected' : ''}`} aria-label="Yêu thích" onClick={() => void toggleFavorite(item)}><Heart fill={item.favorite ? 'currentColor' : 'none'} /></button>
  </article>;
}

function Section({ title, subtitle, items, empty }: { title: string; subtitle?: string; items: MediaItem[]; empty?: string }) {
  return <section className="content-section">
    <div className="section-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{items.length > 4 && <button className="text-button">Xem tất cả <ChevronRight /></button>}</div>
    {items.length ? <div className="card-grid">{items.map((item) => <MediaCard key={item.id} item={item} />)}</div> : <EmptyState compact title={empty ?? 'Chưa có nội dung'} />}
  </section>;
}

function EmptyState({ title, description, compact = false, action }: { title: string; description?: string; compact?: boolean; action?: React.ReactNode }) {
  return <div className={`empty-state ${compact ? 'compact' : ''}`}>
    <div className="empty-icon"><ListMusic /></div><h3>{title}</h3>{description && <p>{description}</p>}{action}
  </div>;
}

function Hero({ importMedia }: { importMedia: () => void }) {
  return <section className="hero">
    <div className="hero-orb"><img src="./brand/mediaflow-logo.png" alt="" /></div>
    <div className="hero-copy"><span className="eyebrow"><WandSparkles /> Không gian media của bạn</span><h1>Phát, sắp xếp và tận hưởng<br /><span>mọi nội dung theo cách riêng.</span></h1><p>Media local và YouTube chính thức trong một giao diện tập trung, riêng tư và không chèn quảng cáo riêng.</p>
      <div className="hero-actions"><button className="primary-button" onClick={importMedia}><Upload /> Mở media</button><button className="secondary-button" onClick={() => document.querySelector<HTMLInputElement>('.search-box input')?.focus()}><Youtube /> Dán liên kết YouTube</button></div>
    </div>
    <div className="hero-stats"><div><strong>Local-first</strong><span>Dữ liệu ở trên máy</span></div><div><strong>2 nguồn</strong><span>Local & YouTube</span></div><div><strong>0</strong><span>Quảng cáo do app chèn</span></div></div>
  </section>;
}

function HomePage() {
  const items = useAppStore((s) => s.items);
  const recent = useAppStore((s) => s.recent);
  const addLocal = useAppStore((s) => s.addLocal);
  return <><Hero importMedia={() => void addLocal()} /><Section title="Tiếp tục thưởng thức" subtitle="Nội dung bạn mở gần đây" items={(recent.length ? recent : items).slice(0, 4)} empty="Thư viện đang chờ bạn" /><Section title="Mới thêm vào thư viện" items={items.slice(0, 8)} /></>;
}

function LibraryPage({ mode = 'all', query = '' }: { mode?: 'all' | 'music' | 'favorites' | 'history'; query?: string }) {
  const all = useAppStore((s) => s.items);
  const recent = useAppStore((s) => s.recent);
  const addLocal = useAppStore((s) => s.addLocal);
  const remove = useAppStore((s) => s.remove);
  const play = useAppStore((s) => s.play);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const items = (mode === 'history' ? recent : all).filter((item) => mode === 'music' ? item.kind === 'audio' : mode === 'favorites' ? item.favorite : true).filter((item) => item.title.toLowerCase().includes(query.toLowerCase()));
  const titles = { all: 'Thư viện của bạn', music: 'Âm nhạc', favorites: 'Nội dung yêu thích', history: 'Lịch sử phát' };
  return <section className="page-panel">
    <div className="page-title"><div><span className="eyebrow">Bộ sưu tập</span><h1>{titles[mode]}</h1><p>{items.length} nội dung · lưu trữ cục bộ</p></div><button className="primary-button" onClick={() => void addLocal()}><FolderPlus /> Thêm media</button></div>
    {items.length ? <div className="media-table" role="table">
      <div className="table-head" role="row"><span>#</span><span>Tên</span><span>Nguồn</span><span>Ngày thêm</span><span></span></div>
      {items.map((item, index) => <div className="table-row" role="row" key={item.id} onDoubleClick={() => play(item)}>
        <span className="row-index">{index + 1}</span><div className="row-title"><MediaArtwork item={item} /><div><strong>{item.title}</strong><small>{item.kind === 'audio' ? 'Âm thanh' : 'Video'}</small></div></div><span><span className={`source-badge ${item.kind}`}>{item.kind === 'youtube' ? <Youtube /> : item.kind === 'audio' ? <Music2 /> : <FileVideo />}{item.source}</span></span><span>{new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(item.createdAt))}</span><div className="row-actions"><button aria-label="Phát" onClick={() => play(item)}><Play /></button><button className={item.favorite ? 'selected' : ''} aria-label="Yêu thích" onClick={() => void toggleFavorite(item)}><Heart fill={item.favorite ? 'currentColor' : 'none'} /></button><button aria-label="Xóa khỏi thư viện" onClick={() => void remove(item)}><Trash2 /></button></div>
      </div>)}
    </div> : <EmptyState title={query ? 'Không tìm thấy nội dung' : 'Chưa có media nào'} description={query ? 'Thử từ khóa khác hoặc mở một tệp mới.' : 'Mở video hoặc âm thanh trên thiết bị để bắt đầu xây dựng thư viện.'} action={<button className="primary-button" onClick={() => void addLocal()}><Upload /> Mở media</button>} />}
  </section>;
}

const settingsSections = [
  { id: 'general', title: 'Chung', icon: SlidersHorizontal },
  { id: 'playback', title: 'Phát media', icon: Play },
  { id: 'downloads', title: 'Tải xuống', icon: Download },
  { id: 'ai', title: 'AI & mô hình', icon: Sparkles },
  { id: 'license', title: 'Bản quyền', icon: Check },
  { id: 'about', title: 'Giới thiệu', icon: CircleHelp },
] as const;

type LicenseProps = { status: LicenseStatus; onActivated: (status: LicenseStatus) => void };

function SettingsPage({ openPage, status, onActivated }: LicenseProps & { openPage: (page: 'downloads' | 'dubbing') => void }) {
  const [section, setSection] = useState<(typeof settingsSections)[number]['id']>('general');
  const settings = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const [folder, setFolder] = useState('');
  const [toolBusy, setToolBusy] = useState(false);
  const [toolMessage, setToolMessage] = useState('');
  const [searchDraft, setSearchDraft] = useState(settings.defaultSearch);
  const [searchSaved, setSearchSaved] = useState(false);
  useEffect(() => { setSearchDraft(settings.defaultSearch); }, [settings.defaultSearch]);
  useEffect(() => { void window.mediaflow.getDownloadFolder().then(setFolder).catch(() => {}); }, [settings.downloadFolder]);
  async function saveSearch(event: FormEvent) {
    event.preventDefault();
    const value = searchDraft.trim();
    if (!value || value === settings.defaultSearch) return;
    await update({ defaultSearch: value });
    setSearchSaved(true);
    window.setTimeout(() => setSearchSaved(false), 2000);
  }
  async function runTool(action: () => Promise<string>) {
    setToolBusy(true); setToolMessage('');
    try { setToolMessage(await action()); }
    catch (error) { setToolMessage(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Thao tác thất bại.'); }
    finally { setToolBusy(false); }
  }
  async function chooseFolder() {
    const chosen = await window.mediaflow.chooseDownloadFolder();
    if (chosen) { setFolder(chosen); await update({ downloadFolder: chosen }); }
  }
  return <section className="page-panel settings-page">
    <div className="page-title"><div><span className="eyebrow">Tùy chỉnh</span><h1>Cài đặt</h1></div></div>
    <div className="settings-grid">
      <nav className="settings-nav" aria-label="Các mục cài đặt">
        {settingsSections.map(({ id, title, icon: Icon }) => <button key={id} type="button"
          id={`settings-${id}`} aria-current={section === id ? 'true' : undefined}
          aria-controls="settings-content" className={section === id ? 'active' : ''}
          onClick={() => setSection(id)}>
          <Icon aria-hidden="true" /> {title}
        </button>)}
      </nav>
      <section className="settings-content" id="settings-content" aria-labelledby={`settings-${section}`}>
        {section === 'general' && <div className="setting-group">
          <h2>Giao diện</h2><p>Chọn cách MediaFlow hiển thị trên thiết bị.</p>
          <div className="theme-options">{(['system', 'light', 'dark'] as ThemeMode[]).map((theme) => <button
            type="button" key={theme} className={settings.theme === theme ? 'selected' : ''}
            aria-pressed={settings.theme === theme} onClick={() => void update({ theme })}>
            <span className={`theme-preview ${theme}`} aria-hidden="true"><i /><b /></span>
            <strong>{theme === 'system' ? 'Theo hệ thống' : theme === 'light' ? 'Sáng' : 'Tối'}</strong>
            {settings.theme === theme && <Check aria-hidden="true" />}
          </button>)}</div>
          <label className="toggle-row">
            <div><strong>Chặn quảng cáo YouTube</strong><span>Ẩn banner và tự bỏ qua quảng cáo trong video khi xem trên YouTube. Thay đổi sẽ tải lại trang đang mở.</span></div>
            <input type="checkbox" checked={settings.blockAds}
              onChange={(event) => void update({ blockAds: event.target.checked })} /><i aria-hidden="true" />
          </label>
          <h2>Từ khóa tìm kiếm mặc định</h2>
          <p>Từ khóa này được dùng cho trang YouTube khi mở Trang chủ (lúc ô tìm kiếm còn trống). Thay đổi sẽ được lưu cho những lần sau.</p>
          <form className="setting-field search-default" onSubmit={(event) => void saveSearch(event)}>
            <input type="text" value={searchDraft} maxLength={200}
              placeholder="Ví dụ: nhạc trữ tình, phim hài, tin tức…" aria-label="Từ khóa tìm kiếm mặc định"
              onChange={(event) => setSearchDraft(event.target.value)} />
            <button className="secondary-button" type="submit"
              disabled={!searchDraft.trim() || searchDraft.trim() === settings.defaultSearch}>
              <Check /> Lưu từ khóa
            </button>
          </form>
          {searchSaved && <p role="status">Đã lưu từ khóa mặc định.</p>}
        </div>}
        {section === 'playback' && <div className="setting-group">
          <h2>Phát media</h2>
          <label className="toggle-row">
            <div><strong>Lưu lịch sử phát</strong><span>Ghi lại các nội dung đã phát trong trình phát thư viện.</span></div>
            <input type="checkbox" checked={settings.rememberPlayback}
              onChange={(event) => void update({ rememberPlayback: event.target.checked })} /><i aria-hidden="true" />
          </label>
          <label className="range-row">
            <div><strong>Âm lượng mặc định của tệp trên máy</strong><span>{Math.round(settings.volume * 100)}%</span></div>
            <input type="range" min="0" max="1" step="0.01" value={settings.volume}
              onChange={(event) => void update({ volume: Number(event.target.value) })} />
          </label>
        </div>}
        {section === 'downloads' && <div className="setting-group">
          <h2>Tải xuống</h2>
          <p>Video/âm thanh tải thẳng từ YouTube (nút trên thanh header) sẽ lưu vào thư mục mặc định dưới đây.</p>
          <div className="setting-field">
            <strong>Thư mục lưu mặc định</strong>
            <code className="setting-path" title={folder}>{folder || 'Đang tải…'}</code>
            <button className="secondary-button" type="button" onClick={() => void chooseFolder()}><FolderOpen /> Đổi thư mục</button>
          </div>
          <p>Công cụ tải mã nguồn mở (yt-dlp) được tải khi bạn tải video lần đầu. YouTube thay đổi thường xuyên nên thỉnh thoảng cần cập nhật.</p>
          <div className="management-actions">
            <button className="secondary-button" type="button" disabled={toolBusy} onClick={() => void runTool(() => window.mediaflow.updateYouTubeTool())}><RefreshCw /> Cập nhật công cụ tải</button>
            <button className="secondary-button" type="button" disabled={toolBusy} onClick={() => void runTool(() => window.mediaflow.installFfmpeg())}><Download /> Tải FFmpeg (chất lượng cao hơn)</button>
          </div>
          {toolMessage && <p role="status">{toolMessage}</p>}
          <button className="primary-button" type="button" onClick={() => openPage('downloads')}><Download /> Mở Trình tải xuống</button>
        </div>}
        {section === 'ai' && <div className="setting-group">
          <h2>AI &amp; mô hình</h2><p>Xem trạng thái VideoDubber và lồng tiếng Việt từ phụ đề local trong AI Studio.</p>
          <label className="range-row">
            <div><strong>Giọng đọc VieNeu mặc định</strong><span>Dùng sẵn khi mở AI Dubbing.</span></div>
            <select value={settings.defaultDubVoice} onChange={(event) => void update({ defaultDubVoice: event.target.value as DubVoice })}>
              {Object.entries(dubVoices).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <button className="secondary-button" type="button" onClick={() => openPage('dubbing')}><Sparkles /> Xem AI Dubbing</button>
        </div>}
        {section === 'license' && <div className="setting-group license-settings">
          <h2>Bản quyền</h2><LicenseForm status={status} onActivated={onActivated} />
        </div>}
        {section === 'about' && <div className="setting-group about-card"><Logo /><div>
          <h2>MediaFlow Studio AI</h2><p>Phiên bản {version}</p>
          <strong>Phần mềm được phát triển bởi ĐiềnNT | 0933934123</strong>
        </div></div>}
      </section>
    </div>
  </section>;
}

function PlayerStage() {
  const current = useAppStore((s) => s.current);
  const playing = useAppStore((s) => s.playing);
  const setPlaying = useAppStore((s) => s.setPlaying);
  const next = useAppStore((s) => s.next);
  const volume = useAppStore((s) => s.settings.volume);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.volume = volume;
  }, [current, volume]);
  useEffect(() => {
    if (!ref.current) return;
    if (playing) void ref.current.play().catch(() => setPlaying(false)); else ref.current.pause();
  }, [playing, current, setPlaying]);
  if (!current) return null;
  const yt = current.url ? getYouTubeId(current.url) : null;
  return <section className="player-stage"><div className="player-head"><button className="text-button"><ArrowLeft /> Thu nhỏ trình phát</button><div><button><Heart /></button><button><MoreHorizontal /></button></div></div><div className={`player-frame ${current.kind === 'audio' ? 'audio-frame' : ''}`}>
    {yt ? <iframe title={current.title} src={youtubeEmbedUrl(yt)} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> : current.kind === 'audio' ? <div className="audio-visual"><MediaArtwork item={current} large /><div className="bars">{Array.from({ length: 42 }, (_, i) => <i key={i} style={{ height: `${20 + ((i * 17) % 65)}%` }} />)}</div><audio ref={ref as React.RefObject<HTMLAudioElement>} src={current.path} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={next} /></div> : <video ref={ref} src={current.path} controls onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={next} />}
  </div><div className="player-meta"><div><span className={`source-badge ${current.kind}`}>{current.kind === 'youtube' ? <Youtube /> : <FileVideo />}{current.source}</span><h1>{current.title}</h1><p>{current.kind === 'youtube' ? 'Phát qua trình phát YouTube chính thức' : 'Media trên thiết bị này'}</p></div><div className="player-buttons"><button className={current.favorite ? 'selected' : ''} onClick={() => void useAppStore.getState().toggleFavorite(current)}><Heart fill={current.favorite ? 'currentColor' : 'none'} /> Yêu thích</button><button disabled><Download /> Tải xuống</button><button disabled><Sparkles /> AI Dubbing <em>Sau</em></button></div></div></section>;
}

function QueuePanel() {
  const queue = useAppStore((s) => s.queue);
  const current = useAppStore((s) => s.current);
  const play = useAppStore((s) => s.play);
  if (!current) return null;
  return <aside className="queue-panel"><div className="queue-heading"><div><h2>Hàng đợi</h2><span>{queue.length} nội dung</span></div><button><MoreHorizontal /></button></div><div className="queue-tools"><button><Repeat2 /> Lặp lại</button><button><ListMusic /> Danh sách</button></div><div className="queue-list">{queue.map((item, index) => <button key={item.id} className={current.id === item.id ? 'current' : ''} onClick={() => play(item)}><span>{current.id === item.id ? <span className="equalizer"><i /><i /><i /></span> : index + 1}</span><MediaArtwork item={item} /><span><strong>{item.title}</strong><small>{item.source}</small></span><MoreHorizontal /></button>)}</div></aside>;
}

function BottomPlayer({ statusOnly = false }: { statusOnly?: boolean }) {
  const current = useAppStore((s) => s.current);
  const playing = useAppStore((s) => s.playing);
  const setPlaying = useAppStore((s) => s.setPlaying);
  const next = useAppStore((s) => s.next);
  const previous = useAppStore((s) => s.previous);
  const settings = useAppStore((s) => s.settings);
  if (!current || statusOnly) return <footer className="status-footer"><span>{statusOnly ? 'youtube.com' : 'Sẵn sàng'}</span><span>MediaFlow Studio AI · Phần mềm được phát triển bởi ĐiềnNT | 0933934123</span></footer>;
  return <footer className="bottom-player"><div className="now-playing"><MediaArtwork item={current} /><div><strong>{current.title}</strong><span>{current.source}</span></div><button><Heart /></button></div><div className="transport"><div><button onClick={previous}><SkipBack fill="currentColor" /></button><button className="main-play" onClick={() => setPlaying(!playing)}>{playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}</button><button onClick={next}><SkipForward fill="currentColor" /></button></div><div className="seek"><span>0:00</span><input type="range" min="0" max="100" value="0" readOnly /><span>--:--</span></div></div><div className="volume"><Volume2 /><input type="range" min="0" max="1" step=".01" value={settings.volume} onChange={(e) => void useAppStore.getState().updateSettings({ volume: Number(e.target.value) })} /><button><Maximize2 /></button></div></footer>;
}

const SIDEBAR_STORAGE_KEY = 'mediaflow.sidebar';
const COMPACT_WINDOW = '(max-width: 1200px)';

export function App() {
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  useEffect(() => {
    let mounted = true;
    async function refresh() {
      try {
        const result = await window.mediaflow.getLicenseStatus();
        if (mounted) setStatus(result);
      } catch {
        if (mounted) setStatus({ active: false, requestCode: '', message: 'Không thể kiểm tra bản quyền. Ứng dụng sẽ tự thử lại.' });
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);

  if (!status) return <div className="splash"><Logo /><span>Đang kiểm tra bản quyền…</span></div>;
  if (!status.active) return <div className="activation-shell">
    <header className="activation-header"><Logo /><WindowControls /></header>
    <main className="activation-content">
      <section className="management-card activation-card">
        <h1>Kích hoạt MediaFlow Studio AI</h1>
        <LicenseForm status={status} onActivated={setStatus} />
      </section>
    </main>
  </div>;
  return <LicensedApp status={status} onActivated={setStatus} />;
}

function LicensedApp({ status, onActivated }: LicenseProps) {
  const [sidebarPreference, setSidebarPreference] = useState(() => localStorage.getItem(SIDEBAR_STORAGE_KEY));
  const [compactWindow, setCompactWindow] = useState(() => matchMedia(COMPACT_WINDOW).matches);
  const sidebarCollapsed = sidebarPreference === null ? compactWindow : sidebarPreference === 'collapsed';
  const [page, setPage] = useState<Page>('home');
  const [query, setQuery] = useState('');
  const [youtube, setYoutube] = useState({ input: '', revision: 0 });
  const [youtubeWatch, setYouTubeWatch] = useState<YouTubeWatch | null>(null);
  const [youtubePlaylistId, setYoutubePlaylistId] = useState<string | null>(null);
  const hydrate = useAppStore((s) => s.hydrate);
  const loading = useAppStore((s) => s.loading);
  const error = useAppStore((s) => s.error);
  const clearError = useAppStore((s) => s.clearError);
  const current = useAppStore((s) => s.current);
  const settings = useAppStore((s) => s.settings);
  const collections = useAppStore((s) => s.collections);
  const selectedYouTubePlaylistId = collections.playlists.some((item) => item.id === youtubePlaylistId)
    ? youtubePlaylistId
    : collections.playlists[0]?.id ?? null;
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => window.mediaflow.onYouTubeWatch(setYouTubeWatch), []);
  useEffect(() => {
    const query = matchMedia(COMPACT_WINDOW);
    const update = () => setCompactWindow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const toggleSidebar = () => {
    const preference = sidebarCollapsed ? 'expanded' : 'collapsed';
    setSidebarPreference(preference);
    localStorage.setItem(SIDEBAR_STORAGE_KEY, preference);
  };
  useEffect(() => useAppStore.subscribe((state, previous) => {
    if (state.current && state.playing && (state.current !== previous.current || !previous.playing)) {
      setPage('watch');
    }
  }), []);
  useEffect(() => {
    const root = document.documentElement;
    const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'dark' : 'light';
  }, [settings.theme]);
  const showYouTube = (input: string) => {
    useAppStore.getState().setPlaying(false);
    setYoutube((previous) => ({ input, revision: previous.revision + 1 }));
    setPage('home');
  };
  const navigate = (nextPage: Page) => {
    if (nextPage === 'home') showYouTube('');
    else {
      if (nextPage !== 'watch') useAppStore.getState().setPlaying(false);
      setPage(nextPage);
    }
  };
  const handleSearch = (value: string) => {
    if (page === 'search' && !youtubeBrowsingUrl(value)) setQuery(value);
    else showYouTube(value);
  };
  const body = useMemo(() => {
    if (page === 'watch' && current) return <PlayerStage />;
    if (page === 'library') return <LibraryPage />;
    if (page === 'music') return <LibraryPage mode="music" />;
    if (page === 'collections') return <CollectionsPage />;
    if (page === 'favorites') return <><CollectionsPage /><LibraryPage mode="favorites" /></>;
    if (page === 'history') return <LibraryPage mode="history" />;
    if (page === 'search') return query ? <LibraryPage query={query} /> : <HomePage />;
    if (page === 'downloads') return <DownloadsPage />;
    if (page === 'dubbing') return <DubbingPage />;
    return <SettingsPage openPage={setPage} status={status} onActivated={onActivated} />;
  }, [page, current, query, status, onActivated]);
  if (loading) return <div className="splash"><img src="./brand/mediaflow-logo.png" alt="" /><Logo /><span>Đang mở không gian media…</span></div>;
  const home = page === 'home';
  const watch = home ? youtubeWatch : null;
  const openVideo = (item: MediaItem) => {
    if (item.kind === 'youtube' && item.url) showYouTube(item.url);
    else useAppStore.getState().play(item);
  };
  return <div className={`app-shell${current && !home ? ' has-player' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}${home ? ' yt-home' : ''}`}>
    <Sidebar page={page} setPage={navigate} collapsed={sidebarCollapsed} />
    <Header page={page} onSearch={handleSearch}
      sidebarCollapsed={sidebarCollapsed} toggleSidebar={toggleSidebar} />
    {home && <YouTubeTools watch={watch} playlistId={selectedYouTubePlaylistId} />}
    <main className={home ? 'main-content youtube-main' : 'main-content'}>
      {home ? <YouTubeHome input={youtube.input || settings.defaultSearch} revision={youtube.revision} retry={() => showYouTube(youtube.input)} /> : body}
    </main>
    {home && <YouTubePanel openVideo={openVideo} selectedId={selectedYouTubePlaylistId} onSelect={setYoutubePlaylistId} />}
    {!home && <QueuePanel />}
    <BottomPlayer statusOnly={home} />
    {error && <div className="toast" role="alert"><span>{error}</span><button onClick={clearError}><X /></button></div>}
  </div>;
}
