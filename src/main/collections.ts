import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { CollectionCommand, CollectionFolder, CollectionPlaylist, Collections, PlaylistEntry } from '../shared/types';

const id = z.string().uuid();
const name = z.string().trim().min(1).max(120);
export const collectionCommand = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('folder.save'), id: id.optional(), name, parentId: id.nullable() }),
  z.object({ kind: z.literal('folder.delete'), id }),
  z.object({ kind: z.literal('playlist.save'), id: id.optional(), name, folderId: id.nullable() }),
  z.object({ kind: z.literal('playlist.delete'), id }),
  z.object({ kind: z.literal('entry.add'), playlistId: id, mediaId: id }),
  z.object({ kind: z.literal('entry.rename'), id, name: z.string().trim().max(120) }),
  z.object({ kind: z.literal('entry.delete'), id }),
  z.object({ kind: z.literal('entry.move'), id, direction: z.enum(['up', 'down']) }),
]);

export class CollectionStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      BEGIN;
      CREATE TABLE IF NOT EXISTS collection_folders (
        id TEXT PRIMARY KEY, name TEXT NOT NULL,
        parent_id TEXT REFERENCES collection_folders(id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS collection_playlists (
        id TEXT PRIMARY KEY, name TEXT NOT NULL,
        folder_id TEXT REFERENCES collection_folders(id) ON DELETE RESTRICT
      );
      CREATE TABLE IF NOT EXISTS collection_entries (
        id TEXT PRIMARY KEY, name TEXT,
        playlist_id TEXT NOT NULL REFERENCES collection_playlists(id) ON DELETE CASCADE,
        media_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        UNIQUE(playlist_id, media_id)
      );
      CREATE INDEX IF NOT EXISTS collection_entry_order ON collection_entries(playlist_id, position);
      INSERT OR IGNORE INTO schema_migrations VALUES (2, datetime('now'));
      COMMIT;
    `);
  }

  list(): Collections {
    const folders = this.db.prepare('SELECT id, name, parent_id AS parentId FROM collection_folders ORDER BY name COLLATE NOCASE').all() as unknown as CollectionFolder[];
    const playlists = this.db.prepare('SELECT id, name, folder_id AS folderId FROM collection_playlists ORDER BY name COLLATE NOCASE').all() as unknown as Omit<CollectionPlaylist, 'entries'>[];
    const rows = this.db.prepare('SELECT id, name, media_id AS mediaId, playlist_id AS playlistId FROM collection_entries ORDER BY position, id').all() as unknown as (PlaylistEntry & { playlistId: string })[];
    const entries = new Map<string, PlaylistEntry[]>();
    for (const { playlistId, ...entry } of rows) {
      const list = entries.get(playlistId) ?? [];
      list.push(entry);
      entries.set(playlistId, list);
    }
    return { folders, playlists: playlists.map((playlist) => ({ ...playlist, entries: entries.get(playlist.id) ?? [] })) };
  }

  change(command: CollectionCommand) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.apply(command);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.list();
  }

  private apply(command: CollectionCommand) {
    const db = this.db;
    switch (command.kind) {
      case 'folder.save': {
        if (!command.id) {
          db.prepare('INSERT INTO collection_folders VALUES (?, ?, ?)').run(randomUUID(), command.name, command.parentId);
          return;
        }
        const loop = db.prepare(`
          WITH RECURSIVE descendants(id) AS (
            SELECT ? UNION SELECT f.id FROM collection_folders f JOIN descendants d ON f.parent_id = d.id
          ) SELECT 1 FROM descendants WHERE id = ?
        `).get(command.id, command.parentId);
        if (loop) throw new Error('Không thể chuyển thư mục vào chính nó hoặc thư mục con.');
        db.prepare('UPDATE collection_folders SET name = ?, parent_id = ? WHERE id = ?').run(command.name, command.parentId, command.id);
        return;
      }
      case 'folder.delete': {
        const folder = db.prepare('SELECT parent_id FROM collection_folders WHERE id = ?').get(command.id);
        if (!folder) return;
        db.prepare('UPDATE collection_folders SET parent_id = ? WHERE parent_id = ?').run(folder.parent_id, command.id);
        db.prepare('UPDATE collection_playlists SET folder_id = ? WHERE folder_id = ?').run(folder.parent_id, command.id);
        db.prepare('DELETE FROM collection_folders WHERE id = ?').run(command.id);
        return;
      }
      case 'playlist.save':
        if (command.id) db.prepare('UPDATE collection_playlists SET name = ?, folder_id = ? WHERE id = ?').run(command.name, command.folderId, command.id);
        else db.prepare('INSERT INTO collection_playlists VALUES (?, ?, ?)').run(randomUUID(), command.name, command.folderId);
        return;
      case 'playlist.delete':
        db.prepare('DELETE FROM collection_playlists WHERE id = ?').run(command.id);
        return;
      case 'entry.add': {
        const added = db.prepare(`
          INSERT INTO collection_entries (id, playlist_id, media_id, position)
          VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM collection_entries WHERE playlist_id = ?))
          ON CONFLICT(playlist_id, media_id) DO NOTHING
        `).run(randomUUID(), command.playlistId, command.mediaId, command.playlistId);
        if (!added.changes) throw new Error('Media này đã có trong danh sách.');
        return;
      }
      case 'entry.rename':
        db.prepare('UPDATE collection_entries SET name = ? WHERE id = ?').run(command.name || null, command.id);
        return;
      case 'entry.delete':
        db.prepare('DELETE FROM collection_entries WHERE id = ?').run(command.id);
        return;
      case 'entry.move': {
        const entry = db.prepare('SELECT playlist_id, position FROM collection_entries WHERE id = ?').get(command.id);
        if (!entry) return;
        const adjacent = command.direction === 'up'
          ? db.prepare('SELECT id, position FROM collection_entries WHERE playlist_id = ? AND position < ? ORDER BY position DESC LIMIT 1')
          : db.prepare('SELECT id, position FROM collection_entries WHERE playlist_id = ? AND position > ? ORDER BY position LIMIT 1');
        const neighbor = adjacent.get(entry.playlist_id, entry.position);
        if (!neighbor) return;
        const update = db.prepare('UPDATE collection_entries SET position = ? WHERE id = ?');
        update.run(neighbor.position, command.id);
        update.run(entry.position, neighbor.id);
      }
    }
  }
}
