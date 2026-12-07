import { describe, expect, it } from 'vitest';
import { MediaStore } from './store';
import { validateDownloadUrl } from './downloads';

describe('collections', () => {
  it('preserves media when renaming, arranging and deleting playlist entries', () => {
    const store = new MediaStore(':memory:');
    try {
      const [first, second] = store.addLocalFiles(['first.mp4', 'second.mp3']);
      const collections = store.collections;
      const { playlists: [playlist] } = collections.change({ kind: 'playlist.save', folderId: null, name: 'Mẫu' });
      collections.change({ kind: 'entry.add', playlistId: playlist.id, mediaId: first.id });
      const { playlists: [{ entries: [, entry] }] } = collections.change({ kind: 'entry.add', playlistId: playlist.id, mediaId: second.id });
      expect(() => collections.change({ kind: 'entry.add', playlistId: playlist.id, mediaId: second.id })).toThrow();
      collections.change({ kind: 'entry.rename', id: entry.id, name: 'Âm thanh' });
      collections.change({ kind: 'entry.move', id: entry.id, direction: 'up' });
      expect(collections.list().playlists[0].entries.map((item) => item.mediaId)).toEqual([second.id, first.id]);
      expect(collections.list().playlists[0].entries[0].name).toBe('Âm thanh');
      collections.change({ kind: 'entry.delete', id: entry.id });
      collections.change({ kind: 'playlist.delete', id: playlist.id });
      expect(store.getSnapshot().items).toHaveLength(2);
    } finally {
      store.close();
    }
  });

  it('rejects folder cycles and moves the contents to the parent on deletion', () => {
    const store = new MediaStore(':memory:');
    try {
      const collections = store.collections;
      const { folders: [root] } = collections.change({ kind: 'folder.save', name: 'A', parentId: null });
      const { folders: [, child] } = collections.change({ kind: 'folder.save', name: 'B', parentId: root.id });
      expect(() => collections.change({ kind: 'folder.save', id: root.id, name: 'A', parentId: child.id })).toThrow();
      collections.change({ kind: 'playlist.save', folderId: root.id, name: 'Playlist' });
      const result = collections.change({ kind: 'folder.delete', id: root.id });
      expect(result.folders).toEqual([{ ...child, parentId: null }]);
      expect(result.playlists[0].folderId).toBeNull();
    } finally {
      store.close();
    }
  });
});

describe('download URLs', () => {
  it('allows a direct HTTPS file and rejects credentialed, non-HTTP and restricted routes', () => {
    expect(validateDownloadUrl('https://example.org/audio.mp3').protocol).toBe('https:');
    expect(() => validateDownloadUrl('https://example.org:8080/audio.mp3')).toThrow();
    expect(() => validateDownloadUrl('https://user:password@example.org/audio.mp3')).toThrow();
    expect(() => validateDownloadUrl('file:///example.mp3')).toThrow();
    expect(() => validateDownloadUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toThrow();
  });
});

describe('playback history preference', () => {
  it('keeps earlier history and skips new entries when recording is turned off', () => {
    const store = new MediaStore(':memory:');
    try {
      const [first, second] = store.addLocalFiles(['first.mp4', 'second.mp3']);
      store.recordPlayback(first.id);
      store.updateSettings({ rememberPlayback: false });
      store.recordPlayback(second.id);
      expect(store.getSnapshot().recent.map((item) => item.id)).toEqual([first.id]);
    } finally {
      store.close();
    }
  });
});
