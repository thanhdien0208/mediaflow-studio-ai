import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Folder, ListMusic, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { CollectionCommand, Collections } from '../shared/types';
import { useAppStore } from './store';

type Draft = { type: 'folder' | 'playlist'; id?: string; name: string; parent: string };
const empty: Collections = { folders: [], playlists: [] };

export function CollectionsPage() {
  const [data, setData] = useState(empty);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [entryDraft, setEntryDraft] = useState<{ id: string; name: string } | null>(null);
  const [mediaId, setMediaId] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const items = useAppStore((state) => state.items);
  const play = useAppStore((state) => state.play);
  const hydrate = useAppStore((state) => state.hydrate);
  const folder = data.folders.find((item) => item.id === folderId);
  const playlist = data.playlists.find((item) => item.id === playlistId);
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const inPlaylist = new Set(playlist?.entries.map((entry) => entry.mediaId));
  const available = items.filter((item) => !inPlaylist.has(item.id));

  useEffect(() => {
    let active = true;
    void window.mediaflow.getCollections().then((collections) => {
      if (active) setData(collections);
    }).catch((reason: Error) => {
      if (active) setError(reason.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể lưu thay đổi.'); }
    finally { setBusy(false); }
  }
  async function change(command: CollectionCommand) {
    setData(await window.mediaflow.changeCollection(command));
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const { id, name, parent, type } = draft;
    void run(async () => {
      if (type === 'folder') await change({ kind: 'folder.save', id, name, parentId: parent || null });
      else await change({ kind: 'playlist.save', id, name, folderId: parent || null });
      setDraft(null);
    });
  }
  function deleteFolder(id: string, parent: string | null) {
    if (!window.confirm('Xóa thư mục? Thư mục con và playlist sẽ được chuyển lên cấp cha.')) return;
    void run(async () => {
      await change({ kind: 'folder.delete', id });
      if (folderId === id) setFolderId(parent);
    });
  }
  function deletePlaylist(id: string) {
    if (!window.confirm('Xóa playlist và các mục trong playlist? Tệp gốc và thư viện vẫn được giữ.')) return;
    void run(async () => {
      await change({ kind: 'playlist.delete', id });
      if (playlistId === id) setPlaylistId(null);
    });
  }
  function folderPath(id: string): string {
    const names: string[] = [];
    let current = data.folders.find((item) => item.id === id);
    while (current) {
      names.unshift(current.name);
      const parent = current.parentId;
      current = data.folders.find((item) => item.id === parent);
    }
    return names.join(' / ');
  }
  function addYoutube(event: FormEvent) {
    event.preventDefault();
    if (!playlist) return;
    void run(async () => {
      const item = await window.mediaflow.addYouTube(url.trim());
      await hydrate();
      await change({ kind: 'entry.add', playlistId: playlist.id, mediaId: item.id });
      setUrl('');
    });
  }

  return <section className="page-panel collection-page">
    <div className="page-title">
      <div><h1>Thư mục và playlist</h1><p>{folder ? folderPath(folder.id) : 'Tất cả thư mục'}</p></div>
      <div className="management-actions">
        <button className="secondary-button" disabled={busy || loading}
          onClick={() => setDraft({ type: 'folder', name: '', parent: folderId ?? '' })}><Plus /> Thư mục</button>
        <button className="primary-button" disabled={busy || loading}
          onClick={() => setDraft({ type: 'playlist', name: '', parent: folderId ?? '' })}><Plus /> Playlist</button>
      </div>
    </div>
    {error && <p className="management-error" role="alert">{error}</p>}
    {draft && <form className="management-card management-form" onSubmit={save}>
      <label>{draft.type === 'folder' ? 'Tên thư mục' : 'Tên playlist'}
        <input required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <label>Thư mục chứa
        <select value={draft.parent} onChange={(event) => setDraft({ ...draft, parent: event.target.value })}>
          <option value="">Cấp gốc</option>
          {data.folders.filter((item) => item.id !== draft.id).map((item) => <option key={item.id} value={item.id}>{folderPath(item.id)}</option>)}
        </select>
      </label>
      <button className="primary-button" disabled={busy}>Lưu</button>
      <button className="secondary-button" type="button" disabled={busy} onClick={() => setDraft(null)}>Đóng</button>
    </form>}
    {loading ? <p role="status">Đang đọc danh sách…</p> : <div className="management-card">
      {folder && <button className="text-button" onClick={() => { setFolderId(folder.parentId); setPlaylistId(null); }}><ArrowLeft /> Lên cấp trên</button>}
      {data.folders.filter((item) => item.parentId === folderId).map((item) => <div className="management-row" key={item.id}>
        <button className="management-item" onClick={() => { setFolderId(item.id); setPlaylistId(null); }}><Folder /> {item.name}</button>
        <button className="icon-button" title="Sửa thư mục" aria-label={`Sửa thư mục ${item.name}`} disabled={busy}
          onClick={() => setDraft({ type: 'folder', id: item.id, name: item.name, parent: item.parentId ?? '' })}><Pencil /></button>
        <button className="icon-button" title="Xóa thư mục" aria-label={`Xóa thư mục ${item.name}`} disabled={busy}
          onClick={() => deleteFolder(item.id, item.parentId)}><Trash2 /></button>
      </div>)}
      {data.playlists.filter((item) => item.folderId === folderId).map((item) => <div className="management-row" key={item.id}>
        <button className="management-item" aria-pressed={playlistId === item.id}
          onClick={() => { setPlaylistId(item.id); setEntryDraft(null); setMediaId(''); }}><ListMusic /> {item.name} <small>{item.entries.length} mục</small></button>
        <button className="icon-button" title="Sửa playlist" aria-label={`Sửa playlist ${item.name}`} disabled={busy}
          onClick={() => setDraft({ type: 'playlist', id: item.id, name: item.name, parent: item.folderId ?? '' })}><Pencil /></button>
        <button className="icon-button" title="Xóa playlist" aria-label={`Xóa playlist ${item.name}`} disabled={busy}
          onClick={() => deletePlaylist(item.id)}><Trash2 /></button>
      </div>)}
      {!data.folders.some((item) => item.parentId === folderId) && !data.playlists.some((item) => item.folderId === folderId) && <p>Chưa có thư mục hoặc playlist ở cấp này.</p>}
    </div>}
    {playlist && <div className="management-card">
      <h2>{playlist.name}</h2>
      <form className="management-form" onSubmit={(event) => {
        event.preventDefault();
        if (!mediaId) return;
        void run(async () => { await change({ kind: 'entry.add', playlistId: playlist.id, mediaId }); setMediaId(''); });
      }}>
        <label>Media trong thư viện
          <select value={mediaId} onChange={(event) => setMediaId(event.target.value)}>
            <option value="">Chọn video hoặc audio</option>
            {available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <button className="primary-button" disabled={busy || !mediaId}>Thêm vào playlist</button>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => void run(async () => {
          const added = await window.mediaflow.openMedia();
          if (added.length) { await hydrate(); setMediaId(added.find((item) => !inPlaylist.has(item.id))?.id ?? ''); }
        })}>Nhập tệp từ máy</button>
      </form>
      <form className="management-form" onSubmit={addYoutube}>
        <label>Liên kết video YouTube
          <input type="url" required maxLength={2048} value={url} placeholder="https://youtu.be/..." onChange={(event) => setUrl(event.target.value)} />
        </label>
        <button className="secondary-button" disabled={busy || !url.trim()}>Thêm liên kết</button>
      </form>
      {!playlist.entries.length && <p>Playlist chưa có video hoặc audio.</p>}
      {playlist.entries.map((entry, index) => {
        const item = itemsById.get(entry.mediaId);
        const name = entry.name || item?.title || 'Media không khả dụng';
        return <div className="management-row entry-row" key={entry.id}>
          <span className="entry-index">{index + 1}</span>
          {entryDraft?.id === entry.id ? <form className="management-form entry-title" onSubmit={(event) => {
            event.preventDefault();
            void run(async () => { await change({ kind: 'entry.rename', ...entryDraft }); setEntryDraft(null); });
          }}>
            <input aria-label="Tên hiển thị" maxLength={120} value={entryDraft.name}
              onChange={(event) => setEntryDraft({ ...entryDraft, name: event.target.value })} />
            <button className="secondary-button" disabled={busy}>Lưu tên</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => setEntryDraft(null)}>Hủy</button>
          </form> : <button className="management-item entry-title" disabled={!item}
            onClick={() => { if (item) play(item); }}><Play /> {name}</button>}
          <button className="icon-button" title="Đổi tên mục" aria-label={`Đổi tên ${name}`} disabled={busy}
            onClick={() => setEntryDraft({ id: entry.id, name: entry.name ?? item?.title ?? '' })}><Pencil /></button>
          <button className="icon-button" title="Lên" aria-label={`Đưa ${name} lên`} disabled={busy || index === 0}
            onClick={() => void run(() => change({ kind: 'entry.move', id: entry.id, direction: 'up' }))}><ArrowUp /></button>
          <button className="icon-button" title="Xuống" aria-label={`Đưa ${name} xuống`} disabled={busy || index === playlist.entries.length - 1}
            onClick={() => void run(() => change({ kind: 'entry.move', id: entry.id, direction: 'down' }))}><ArrowDown /></button>
          <button className="icon-button" title="Gỡ khỏi playlist" aria-label={`Gỡ ${name} khỏi playlist`} disabled={busy}
            onClick={() => void run(() => change({ kind: 'entry.delete', id: entry.id }))}><Trash2 /></button>
        </div>;
      })}
    </div>}
  </section>;
}
