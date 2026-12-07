import { useEffect, useRef, useState } from 'react';
import { youtubePageUrl } from '../shared/youtube';

export function YouTubeHome({ input, revision, retry }: {
  input: string;
  revision: number;
  retry: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [failedRevision, setFailedRevision] = useState<number>();
  const failed = failedRevision === revision;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let active = true;
    const onError = () => { if (active) setFailedRevision(revision); };
    const unsubscribe = window.mediaflow.onYouTubeError(onError);
    const update = () => {
      const { x, y, width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      void window.mediaflow.showYouTube({
        input, revision,
        x: Math.round(x), y: Math.round(y),
        width: Math.round(width), height: Math.round(height),
      }).catch(onError);
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
      unsubscribe();
    };
  }, [input, revision]);

  useEffect(() => () => { void window.mediaflow.showYouTube(null).catch(() => {}); }, []);

  return <div ref={host} className="youtube-home" aria-label="Trang YouTube">
    <div role="status">{failed ? 'Không tải được YouTube.' : 'Đang kết nối YouTube…'}</div>
    {failed && <div className="youtube-fallback-actions">
      <button className="primary-button" onClick={retry}>Thử lại</button>
      <button className="secondary-button" onClick={() => void window.mediaflow.openExternal(youtubePageUrl(input))}>Mở trong trình duyệt</button>
    </div>}
  </div>;
}
