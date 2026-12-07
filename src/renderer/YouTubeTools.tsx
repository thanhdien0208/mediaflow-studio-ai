import { useEffect, useState } from 'react';
import { FileAudio, FileVideo, Heart, Plus } from 'lucide-react';
import type { YouTubeWatch } from '../shared/types';
import { useAppStore } from './store';

export function YouTubeTools({ watch, playlistId }: { watch: YouTubeWatch | null; playlistId: string | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const items = useAppStore((state) => state.items);
  const collections = useAppStore((state) => state.collections);
  const applyCollections = useAppStore((state) => state.applyCollections);
  const hydrate = useAppStore((state) => state.hydrate);
  useEffect(() => { setMessage(''); }, [watch?.url]);

  const playlist = collections.playlists.find((item) => item.id === playlistId);
  const stored = items.find((item) => item.kind === 'youtube' && item.url === watch?.url);
  const isFavorite = !!stored?.favorite;
  const alreadyInPlaylist = !!stored && !!playlist?.entries.some((entry) => entry.mediaId === stored.id);

  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setMessage('');
    try {
      await action();
      if (success) setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Thao tác thất bại.');
    } finally { setBusy(false); }
  }

  function download(kind: 'video' | 'audio') {
    if (!watch) return;
    void run(async () => {
      const job = await window.mediaflow.startYouTubeDownload(watch.url, kind);
      if (!job) throw new Error('Đã hủy tải (cần đồng ý cài công cụ tải).');
    }, kind === 'video' ? 'Đã bắt đầu tải video. Xem tiến độ ở trang Tải xuống.' : 'Đã bắt đầu tải âm thanh. Xem tiến độ ở trang Tải xuống.');
  }

  function toggleFavorite() {
    if (!watch) return;
    void run(async () => {
      const media = stored ?? await window.mediaflow.addYouTube(watch.url, watch.title);
      await window.mediaflow.toggleFavorite(media.id);
      await hydrate();
    }, isFavorite ? 'Đã bỏ khỏi danh sách Yêu thích.' : 'Đã thêm vào danh sách Yêu thích.');
  }

  function addToSelectedList() {
    if (!playlist || !watch) return;
    void run(async () => {
      applyCollections(await window.mediaflow.saveWatchingVideo(playlist.id, watch.url));
      await hydrate();
    }, `Đã thêm video vào “${playlist.name}”.`);
  }

  const disabled = busy || !watch;
  return <div className="youtube-tools" role="group" aria-label="Công cụ video YouTube">
    <button className="secondary-button" type="button"
      title={watch ? 'Tải thẳng video đang xem về máy (MP4)' : 'Mở một video để dùng'}
      disabled={disabled} onClick={() => download('video')}><FileVideo /> <span>Tải video</span></button>
    <button className="secondary-button" type="button"
      title={watch ? 'Tải thẳng âm thanh video đang xem về máy (M4A)' : 'Mở một video để dùng'}
      disabled={disabled} onClick={() => download('audio')}><FileAudio /> <span>Tải audio</span></button>
    <button className={`secondary-button${isFavorite ? ' favorite-active' : ''}`} type="button"
      title={!watch ? 'Mở một video để dùng' : isFavorite ? 'Bỏ video đang xem khỏi danh sách Yêu thích' : 'Thêm video đang xem vào danh sách Yêu thích'}
      aria-pressed={isFavorite} disabled={disabled} onClick={toggleFavorite}>
      <Heart fill={isFavorite ? 'currentColor' : 'none'} /> <span>Yêu thích</span>
    </button>
    <button className="secondary-button yt-save-button" type="button"
      aria-label={playlist ? `Thêm video đang xem vào danh sách ${playlist.name}` : 'Chọn một danh sách ở bên dưới để thêm video'}
      title={!watch ? 'Mở một video để thêm vào danh sách' : !playlist ? 'Chọn một danh sách ở bên dưới' : alreadyInPlaylist ? `Video đã có trong “${playlist.name}”` : `Thêm vào “${playlist.name}”`}
      disabled={disabled || !playlist || alreadyInPlaylist} onClick={addToSelectedList}>
      <Plus /> <span>{alreadyInPlaylist ? 'Đã có trong danh sách' : 'Thêm vào danh sách'}</span>
    </button>
    {message && <span className="youtube-tools-status" role="status" title={message}>{message}</span>}
  </div>;
}
