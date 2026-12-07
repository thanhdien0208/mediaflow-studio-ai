import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import type { MediaItem } from '../shared/types';
import { useAppStore } from './store';

export function YouTubePanel({ openVideo, selectedId, onSelect }: {
  openVideo: (item: MediaItem) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const collections = useAppStore((state) => state.collections);
  const items = useAppStore((state) => state.items);
  const applyCollections = useAppStore((state) => state.applyCollections);
  const [collapsed, setCollapsed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const groups = collections.playlists;
  const selected = groups.find((group) => group.id === selectedId) ?? groups[0];
  const itemsById = new Map(items.map((item) => [item.id, item]));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Thao tác thất bại.'); }
    finally { setBusy(false); }
  }

  function submitCreate() {
    const name = newName.trim();
    if (!name) return;
    void run(async () => {
      const before = new Set(groups.map((group) => group.id));
      const saved = await window.mediaflow.changeCollection({ kind: 'playlist.save', folderId: null, name });
      applyCollections(saved);
      const created = saved.playlists.find((group) => !before.has(group.id));
      if (created) onSelect(created.id);
      setCreating(false);
      setNewName('');
    });
  }

  function submitRename() {
    const name = renameName.trim();
    if (!selected || !name) return;
    void run(async () => {
      applyCollections(await window.mediaflow.changeCollection({ kind: 'playlist.save', id: selected.id, folderId: selected.folderId, name }));
      setRenaming(false);
    });
  }

  function deleteGroup() {
    if (!selected || !window.confirm(`Xóa danh sách “${selected.name}”? Các video bên trong sẽ bị gỡ khỏi danh sách (vẫn còn trong Thư viện).`)) return;
    void run(async () => {
      applyCollections(await window.mediaflow.changeCollection({ kind: 'playlist.delete', id: selected.id }));
      onSelect(null);
    });
  }

  function removeEntry(id: string) {
    void run(async () => {
      applyCollections(await window.mediaflow.changeCollection({ kind: 'entry.delete', id }));
    });
  }

  return <section className="yt-panel" aria-label="Danh sách video">
    <div className="yt-panel-head">
      <button className="yt-panel-toggle" type="button" aria-expanded={!collapsed}
        onClick={() => setCollapsed((value) => !value)}>
        {collapsed ? <ChevronUp /> : <ChevronDown />}
        <strong>DANH SÁCH VIDEO</strong>
        <span>· {groups.length} nhóm</span>
      </button>
      {creating ? <form className="yt-panel-create" onSubmit={(event) => { event.preventDefault(); submitCreate(); }}>
        <input autoFocus value={newName} maxLength={120} placeholder="Tên danh sách mới"
          aria-label="Tên danh sách mới" onChange={(event) => setNewName(event.target.value)} />
        <button className="icon-button" type="submit" aria-label="Tạo danh sách" title="Tạo" disabled={busy || !newName.trim()}><Check /></button>
        <button className="icon-button" type="button" aria-label="Hủy" title="Hủy" disabled={busy}
          onClick={() => { setCreating(false); setNewName(''); }}><X /></button>
      </form> : <button className="secondary-button" type="button" disabled={busy}
        onClick={() => { setCreating(true); setNewName(''); setError(''); }}><Plus /> <span>Danh sách</span></button>}
    </div>

    {!collapsed && <div className="yt-panel-content">
      {groups.length ? <>
        <div className="yt-panel-tabs" role="tablist">
          {groups.map((group) => <button key={group.id} type="button" role="tab"
            aria-selected={selected?.id === group.id}
            className={selected?.id === group.id ? 'yt-tab active' : 'yt-tab'}
            onClick={() => { onSelect(group.id); setRenaming(false); }}>
            {group.name} <small>· {group.entries.length}</small>
          </button>)}
        </div>
        {selected && <div className="yt-panel-body">
          <div className="yt-panel-actions">
            {renaming ? <form className="yt-panel-create" onSubmit={(event) => { event.preventDefault(); submitRename(); }}>
              <input autoFocus value={renameName} maxLength={120} aria-label="Tên mới của danh sách"
                onChange={(event) => setRenameName(event.target.value)} />
              <button className="icon-button" type="submit" aria-label="Lưu tên" title="Lưu" disabled={busy || !renameName.trim()}><Check /></button>
              <button className="icon-button" type="button" aria-label="Hủy" title="Hủy" disabled={busy} onClick={() => setRenaming(false)}><X /></button>
            </form> : <>
              <span className="yt-panel-current">Đang chọn: <strong>{selected.name}</strong></span>
              <button className="text-button" type="button" disabled={busy}
                onClick={() => { setRenaming(true); setRenameName(selected.name); }}><Pencil /> Đổi tên</button>
              <button className="text-button danger" type="button" disabled={busy} onClick={deleteGroup}><Trash2 /> Xóa danh sách</button>
            </>}
          </div>
          {selected.entries.length ? <ul className="yt-video-list">
            {selected.entries.map((entry, index) => {
              const media = itemsById.get(entry.mediaId);
              const name = entry.name || media?.title || 'Media không khả dụng';
              return <li className="yt-video-row" key={entry.id}>
                <button className="yt-video-play" type="button" disabled={busy || !media}
                  title={media ? `Phát: ${name}` : 'Media không khả dụng'}
                  onClick={() => { if (media) openVideo(media); }}>
                  <span className="yt-video-index">{index + 1}</span>
                  {media?.thumbnail ? <img src={media.thumbnail} alt="" /> : <span className="yt-video-thumb"><Play /></span>}
                  <span className="yt-video-title">{name}</span>
                </button>
                <button className="icon-button" type="button" aria-label={`Gỡ ${name} khỏi danh sách`}
                  title="Gỡ khỏi danh sách" disabled={busy} onClick={() => removeEntry(entry.id)}><X /></button>
              </li>;
            })}
          </ul> : <p className="yt-panel-empty">Danh sách này chưa có video. Mở một video rồi bấm “＋ Danh sách” ở trên để thêm.</p>}
        </div>}
      </> : <p className="yt-panel-empty">Chưa có danh sách nào. Bấm “＋ Danh sách” để tạo nhóm đầu tiên.</p>}
      {error && <p className="yt-panel-error" role="alert">{error}</p>}
    </div>}
  </section>;
}
