import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppSettings, AppSnapshot, MediaItem, MediaKind } from '../shared/types';
import { getYouTubeId, DEFAULT_DISCOVERY_QUERY } from '../shared/youtube';
import { defaultDubVoice } from '../shared/dub-voices';
import { CollectionStore } from './collections';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  locale: 'vi',
  volume: 0.8,
  rememberPlayback: true,
  blockAds: true,
  defaultDubVoice,
  downloadFolder: null,
  defaultSearch: DEFAULT_DISCOVERY_QUERY,
};

type MediaRow = {
  id: string;
  title: string;
  source: string;
  kind: MediaKind;
  file_path: string | null;
  url: string | null;
  thumbnail: string | null;
  duration_ms: number | null;
  created_at: string;
  favorite: number;
};

export class MediaStore {
  private readonly db: DatabaseSync;
  readonly collections: CollectionStore;

  constructor(databasePath: string) {
    this.db = new DatabaseSync(databasePath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.migrate();
    if (databasePath !== ':memory:' && !this.db.prepare('SELECT 1 FROM schema_migrations WHERE version = 2').get()) {
      const backupPath = `${databasePath}.pre-collections-${randomUUID()}.bak`;
      this.db.prepare('VACUUM INTO ?').run(backupPath);
    }
    this.collections = new CollectionStore(this.db);
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS media_items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        source TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('video','audio','youtube')),
        file_path TEXT,
        url TEXT,
        thumbnail TEXT,
        duration_ms INTEGER,
        created_at TEXT NOT NULL,
        favorite INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS media_file_unique ON media_items(file_path) WHERE file_path IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS media_url_unique ON media_items(url) WHERE url IS NOT NULL;
      CREATE TABLE IF NOT EXISTS playback_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        played_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS history_media_time ON playback_history(media_id, played_at DESC);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS app_license (id INTEGER PRIMARY KEY CHECK(id = 1), license_text TEXT NOT NULL);
      INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (1, datetime('now'));
    `);
  }

  getLicense(): string {
    const row = this.db.prepare('SELECT license_text FROM app_license WHERE id = 1').get();
    return typeof row?.license_text === 'string' ? row.license_text : '';
  }

  saveLicense(text: string) {
    this.db.prepare(`
      INSERT INTO app_license(id, license_text) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET license_text = excluded.license_text
    `).run(text);
  }

  private toItem(row: MediaRow): MediaItem {
    return {
      id: row.id,
      title: row.title,
      source: row.source,
      kind: row.kind,
      path: row.file_path ? pathToFileURL(row.file_path).href : undefined,
      url: row.url ?? undefined,
      thumbnail: row.thumbnail ?? undefined,
      durationMs: row.duration_ms ?? undefined,
      createdAt: row.created_at,
      favorite: Boolean(row.favorite),
    };
  }

  getSettings(): AppSettings {
    const rows = this.db.prepare('SELECT key, value_json FROM settings').all() as Array<{ key: string; value_json: string }>;
    const saved = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value_json)]));
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const statement = this.db.prepare(`
      INSERT INTO settings(key, value_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
    `);
    const now = new Date().toISOString();
    for (const [key, value] of Object.entries(patch)) statement.run(key, JSON.stringify(value), now);
    return this.getSettings();
  }

  getSnapshot(): AppSnapshot {
    const items = (this.db.prepare('SELECT * FROM media_items ORDER BY created_at DESC').all() as MediaRow[]).map((r) => this.toItem(r));
    const recent = (this.db.prepare(`
      SELECT m.* FROM media_items m
      JOIN (SELECT media_id, MAX(played_at) last_played FROM playback_history GROUP BY media_id) h ON h.media_id = m.id
      ORDER BY h.last_played DESC LIMIT 12
    `).all() as MediaRow[]).map((r) => this.toItem(r));
    return { items, recent, favorites: items.filter((item) => item.favorite), settings: this.getSettings() };
  }

  addLocalFiles(paths: string[]): MediaItem[] {
    const select = this.db.prepare('SELECT * FROM media_items WHERE file_path = ?');
    const insert = this.db.prepare(`
      INSERT INTO media_items(id, title, source, kind, file_path, created_at)
      VALUES (?, ?, 'Thiết bị này', ?, ?, ?)
    `);
    const output: MediaItem[] = [];
    for (const filePath of paths) {
      const existing = select.get(filePath) as MediaRow | undefined;
      if (existing) { output.push(this.toItem(existing)); continue; }
      const extension = extname(filePath).toLowerCase();
      const audio = ['.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.opus'].includes(extension);
      const id = randomUUID();
      insert.run(id, basename(filePath, extension), audio ? 'audio' : 'video', filePath, new Date().toISOString());
      output.push(this.toItem(this.db.prepare('SELECT * FROM media_items WHERE id = ?').get(id) as MediaRow));
    }
    return output;
  }

  addYouTube(url: string, title?: string): MediaItem {
    const videoId = getYouTubeId(url);
    if (!videoId) throw new Error('Liên kết YouTube không hợp lệ.');
    const canonical = `https://www.youtube.com/watch?v=${videoId}`;
    const existing = this.db.prepare('SELECT * FROM media_items WHERE url = ?').get(canonical) as MediaRow | undefined;
    if (existing) {
      if (title && existing.title === `YouTube · ${videoId}`) {
        this.db.prepare('UPDATE media_items SET title = ? WHERE id = ?').run(title, existing.id);
        return this.toItem({ ...existing, title });
      }
      return this.toItem(existing);
    }
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO media_items(id, title, source, kind, url, thumbnail, created_at)
      VALUES (?, ?, 'YouTube', 'youtube', ?, ?, ?)
    `).run(id, title || `YouTube · ${videoId}`, canonical, `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, new Date().toISOString());
    return this.toItem(this.db.prepare('SELECT * FROM media_items WHERE id = ?').get(id) as MediaRow);
  }

  toggleFavorite(id: string): boolean {
    const row = this.db.prepare('SELECT favorite FROM media_items WHERE id = ?').get(id) as { favorite: number } | undefined;
    if (!row) throw new Error('Không tìm thấy nội dung.');
    const next = row.favorite ? 0 : 1;
    this.db.prepare('UPDATE media_items SET favorite = ? WHERE id = ?').run(next, id);
    return Boolean(next);
  }

  recordPlayback(id: string) {
    if (!this.getSettings().rememberPlayback) return;
    this.db.prepare('INSERT INTO playback_history(media_id, played_at) VALUES (?, ?)').run(id, new Date().toISOString());
  }

  removeMedia(id: string) {
    this.db.prepare('DELETE FROM media_items WHERE id = ?').run(id);
  }

  close() { this.db.close(); }
}
