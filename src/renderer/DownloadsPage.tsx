import { useEffect, useState, type FormEvent } from 'react';
import { Download, FolderOpen, Youtube } from 'lucide-react';
import type { DownloadJob } from '../shared/types';

const status: Record<DownloadJob['state'], string> = {
  downloading: 'Đang tải', completed: 'Hoàn tất', failed: 'Thất bại', canceled: 'Đã hủy',
};
const megabytes = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

export function DownloadsPage() {
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [url, setUrl] = useState('');
  const [kind, setKind] = useState<'audio' | 'video'>('video');
  const [authorized, setAuthorized] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void window.mediaflow.listDownloads().then((items) => {
        if (active) setJobs(items);
      }).catch((reason: Error) => { if (active) setError(reason.message); });
    };
    refresh();
    const timer = setInterval(refresh, 800);
    return () => { active = false; clearInterval(timer); };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPicking(true);
    setError('');
    try {
      const job = await window.mediaflow.startDownload(url.trim(), kind, authorized);
      if (job) {
        setJobs(await window.mediaflow.listDownloads());
        setUrl('');
        setAuthorized(false);
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể bắt đầu tải.'); }
    finally { setPicking(false); }
  }

  function act(action: Promise<void>) {
    void action.catch((reason: Error) => setError(reason.message));
  }

  return <section className="page-panel">
    <div className="page-title"><div><h1>Tải video và audio</h1><p>Tải thẳng video đang xem bằng nút trên thanh header, hoặc dán URL HTTP(S) trỏ trực tiếp đến tệp bạn được phép tải.</p></div></div>
    <form className="management-card" onSubmit={(event) => void submit(event)}>
      <div className="management-form">
        <label>URL tệp
          <input type="url" maxLength={4096} required placeholder="https://…/video.mp4" value={url}
            onChange={(event) => setUrl(event.target.value)} />
        </label>
        <label>Loại tệp
          <select value={kind} onChange={(event) => setKind(event.target.value === 'audio' ? 'audio' : 'video')}>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
          </select>
        </label>
        <button className="primary-button" disabled={!url.trim() || !authorized || picking}><Download /> Chọn thư mục và tải</button>
      </div>
      <label className="download-permission">
        <input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
        Tôi có quyền tải tệp này và nguồn cho phép tải.
      </label>
      <p>Với video YouTube, dùng tùy chọn tải chính thức của YouTube khi video đủ điều kiện.</p>
    </form>
    {error && <p className="management-error" role="alert">{error}</p>}
    <div className="management-card">
      <h2>Tác vụ trong phiên này</h2>
      {!jobs.length && <p>Chưa có tệp đang tải.</p>}
      {jobs.map((job) => <div className="management-row download-row" key={job.id}>
        <div className="download-info">
          <strong>{job.source === 'youtube' ? <><Youtube aria-hidden="true" /> {job.name}</> : job.name}</strong>
          {job.percent !== undefined
            ? <small>{job.step ?? status[job.state]}{job.state === 'downloading' && ` · ${job.percent}%`}</small>
            : <small>{status[job.state]} · {megabytes.format(job.bytes / 1024 ** 2)} MB
                {job.total !== null && ` / ${megabytes.format(job.total / 1024 ** 2)} MB`}
              </small>}
          {job.state === 'downloading' && (job.percent !== undefined
            ? <progress aria-label={`Đang tải ${job.name}`} max={100} value={job.percent} />
            : <progress aria-label={`Đang tải ${job.name}`}
                max={job.total && job.total > 0 ? job.total : undefined}
                value={job.total && job.total > 0 ? job.bytes : undefined} />)}
          {job.error && <small className="management-error" role="alert">{job.error}</small>}
        </div>
        {job.state === 'downloading' && <button type="button" className="secondary-button" onClick={() => act(window.mediaflow.cancelDownload(job.id))}>Hủy</button>}
        {job.state === 'completed' && <button type="button" className="secondary-button" onClick={() => act(window.mediaflow.revealDownload(job.id))}><FolderOpen /> Hiện tệp</button>}
      </div>)}
    </div>
  </section>;
}
