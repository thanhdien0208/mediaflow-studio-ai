import { create } from 'zustand';
import type { AppSettings, Collections, MediaItem } from '../shared/types';
import { defaultDubVoice } from '../shared/dub-voices';
import { DEFAULT_DISCOVERY_QUERY } from '../shared/youtube';

const emptyCollections: Collections = { folders: [], playlists: [] };

type AppState = {
  items: MediaItem[];
  recent: MediaItem[];
  settings: AppSettings;
  collections: Collections;
  current: MediaItem | null;
  queue: MediaItem[];
  playing: boolean;
  loading: boolean;
  error: string | null;
  hydrate(): Promise<void>;
  refreshCollections(): Promise<void>;
  applyCollections(collections: Collections): void;
  addLocal(): Promise<void>;
  addYouTube(url: string): Promise<MediaItem>;
  play(item: MediaItem): void;
  toggleFavorite(item: MediaItem): Promise<void>;
  remove(item: MediaItem): Promise<void>;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  setPlaying(value: boolean): void;
  next(): void;
  previous(): void;
  clearError(): void;
};

export const useAppStore = create<AppState>((set, get) => ({
  items: [],
  recent: [],
  settings: { theme: 'system', locale: 'vi', volume: 0.8, rememberPlayback: true, blockAds: true, defaultDubVoice, downloadFolder: null, defaultSearch: DEFAULT_DISCOVERY_QUERY },
  collections: emptyCollections,
  current: null,
  queue: [],
  playing: false,
  loading: true,
  error: null,

  async hydrate() {
    try {
      const [snapshot, collections] = await Promise.all([
        window.mediaflow.getSnapshot(),
        window.mediaflow.getCollections().catch(() => emptyCollections),
      ]);
      set({ ...snapshot, collections, loading: false });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Không thể mở dữ liệu ứng dụng.', loading: false });
    }
  },
  async refreshCollections() {
    try { set({ collections: await window.mediaflow.getCollections() }); }
    catch (error) { set({ error: error instanceof Error ? error.message : 'Không thể đọc danh sách.' }); }
  },
  applyCollections(collections) { set({ collections }); },
  async addLocal() {
    try {
      const added = await window.mediaflow.openMedia();
      if (!added.length) return;
      set((state) => ({ items: [...added, ...state.items.filter((x) => !added.some((a) => a.id === x.id))] }));
      get().play(added[0]);
    } catch (error) { set({ error: error instanceof Error ? error.message : 'Không thể nhập media.' }); }
  },
  async addYouTube(url) {
    try {
      const item = await window.mediaflow.addYouTube(url);
      set((state) => ({ items: [item, ...state.items.filter((x) => x.id !== item.id)] }));
      get().play(item);
      return item;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Liên kết không hợp lệ.';
      set({ error: message });
      throw error;
    }
  },
  play(item) {
    const state = get();
    const queue = state.queue.some((x) => x.id === item.id) ? state.queue : [item, ...state.queue];
    set({ current: item, queue, playing: true });
    void window.mediaflow.recordPlayback(item.id);
  },
  async toggleFavorite(item) {
    try {
      const favorite = await window.mediaflow.toggleFavorite(item.id);
      set((state) => ({
        items: state.items.map((x) => x.id === item.id ? { ...x, favorite } : x),
        current: state.current?.id === item.id ? { ...state.current, favorite } : state.current,
      }));
    } catch (error) { set({ error: error instanceof Error ? error.message : 'Không thể cập nhật yêu thích.' }); }
  },
  async remove(item) {
    try {
      await window.mediaflow.removeMedia(item.id);
      set((state) => ({
        items: state.items.filter((x) => x.id !== item.id),
        queue: state.queue.filter((x) => x.id !== item.id),
        current: state.current?.id === item.id ? null : state.current,
      }));
    } catch (error) { set({ error: error instanceof Error ? error.message : 'Không thể xóa khỏi thư viện.' }); }
  },
  async updateSettings(patch) {
    try { set({ settings: await window.mediaflow.updateSettings(patch) }); }
    catch (error) { set({ error: error instanceof Error ? error.message : 'Không thể lưu cài đặt.' }); }
  },
  setPlaying: (playing) => set({ playing }),
  next() {
    const { current, queue } = get();
    if (!queue.length) return;
    const index = current ? queue.findIndex((x) => x.id === current.id) : -1;
    get().play(queue[(index + 1) % queue.length]);
  },
  previous() {
    const { current, queue } = get();
    if (!queue.length) return;
    const index = current ? queue.findIndex((x) => x.id === current.id) : 0;
    get().play(queue[(index - 1 + queue.length) % queue.length]);
  },
  clearError: () => set({ error: null }),
}));
