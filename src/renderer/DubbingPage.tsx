import { useEffect, useState, type FormEvent } from 'react';
import { FileAudio, FileVideo, Languages, Save } from 'lucide-react';
import type { DubFile, DubInput, DubJob, DubOutput, DubSnapshot } from '../shared/types';
import { dubVoices, type DubVoice } from '../shared/dub-voices';
import { useAppStore } from './store';

const stages: Record<DubJob['stage'], string> = {
  preparing: 'Đang chuẩn bị', translating: 'Đang chuẩn hóa và dịch',
  synthesizing: 'Đang tạo giọng tiếng Việt', mixing: 'Đang ghép video',
  completed: 'Hoàn tất', failed: 'Thất bại', canceled: 'Đã hủy',
};
const activeStages = new Set<DubJob['stage']>(['preparing', 'translating', 'synthesizing', 'mixing']);

export function DubbingPage() {
  const [snapshot, setSnapshot] = useState<DubSnapshot>();
  const [subtitles, setSubtitles] = useState<DubFile>();
  const [video, setVideo] = useState<DubFile>();
  const [language, setLanguage] = useState<'en' | 'vi'>('en');
  const [voiceId, setVoiceId] = useState<DubVoice>(useAppStore.getState().settings.defaultDubVoice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const active = snapshot?.jobs.some((job) => activeStages.has(job.stage));

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void window.mediaflow.getDubbing().then((value) => {
        if (mounted) setSnapshot(value);
      }).catch((reason: Error) => { if (mounted) setError(reason.message); });
    };
    refresh();
    const timer = setInterval(refresh, 750);
    return () => { mounted = false; clearInterval(timer); };
  }, []);

  async function run(action: () => Promise<void>) {
    setError('');
    setNotice('');
    setBusy(true);
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Thao tác thất bại.'); }
    finally { setBusy(false); }
  }

  function pick(kind: DubInput) {
    void run(async () => {
      const file = await window.mediaflow.chooseDubFile(kind);
      if (!file) return;
      if (kind === 'subtitles') setSubtitles(file);
      else setVideo(file);
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!subtitles) return;
    void run(async () => {
      await window.mediaflow.startDub({ subtitlesId: subtitles.id, videoId: video?.id, language, voiceId });
      setSnapshot(await window.mediaflow.getDubbing());
    });
  }

  function save(id: string, output: DubOutput) {
    void run(async () => {
      if (await window.mediaflow.exportDub(id, output)) setNotice('Đã lưu tệp.');
    });
  }

  return <section className="page-panel dubbing-studio">
    <div className="page-title">
      <div><h1>AI Dubbing</h1><p>Lồng tiếng Việt từ phụ đề local với VideoDubber · CPU · Xử lý trước</p></div>
    </div>
    {!snapshot ? <p role="status">Đang kiểm tra engine…</p> :
      !snapshot.supported ?
        <div className="management-card">
          <strong>AI Dubbing đang được phát triển cho nền tảng này</strong>
          <p>Tính năng lồng tiếng hiện mới hỗ trợ Windows x64. Bản cho macOS đang được hoàn thiện. Các chức năng phát, quản lý media và mở YouTube vẫn dùng bình thường.</p>
        </div> :
      <div className="management-card">
        <strong>{snapshot.ready ? 'VideoDubber local đã được chuẩn bị' : 'Chưa cài engine hoặc dữ liệu mô hình'}</strong>
        {!snapshot.ready && <p>Chạy <code>scripts/setup-dubbing.ps1</code> trong thư mục dự án để cài engine và tải mô hình đã khóa phiên bản.</p>}
      </div>}
    {snapshot?.supported && <form className="management-card" onSubmit={submit}>
      <p>Chọn tệp bạn có quyền xử lý. Dùng phụ đề SRT/VTT UTF-8. Chọn thêm video MP4 để xuất bản đã ghép tiếng.</p>
      <div className="management-form">
        <button className="secondary-button" type="button" disabled={busy || active} onClick={() => pick('subtitles')}>
          <Languages /> Chọn phụ đề
        </button>
        <span className="dubbing-file">{subtitles?.name ?? 'Chưa chọn phụ đề'}</span>
        <button className="secondary-button" type="button" disabled={busy || active} onClick={() => pick('video')}>
          <FileVideo /> Chọn MP4
        </button>
        <span className="dubbing-file">{video?.name ?? 'Chỉ xuất audio và phụ đề'}</span>
        {video && <button type="button" className="text-button" disabled={busy || active} onClick={() => setVideo(undefined)}>Bỏ chọn video</button>}
      </div>
      <div className="management-form dubbing-options">
        <label>Ngôn ngữ phụ đề
          <select disabled={busy || active} value={language} onChange={(event) => setLanguage(event.target.value === 'vi' ? 'vi' : 'en')}>
            <option value="en">Tiếng Anh → Tiếng Việt</option>
            <option value="vi">Tiếng Việt</option>
          </select>
        </label>
        <label>Giọng đọc VieNeu
          <select value={voiceId} disabled={busy || active}
            onChange={(event) => setVoiceId(event.target.value as DubVoice)}>
            {Object.entries(dubVoices).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button className="primary-button" disabled={!snapshot?.ready || !subtitles || busy || active}>
          <FileAudio /> Bắt đầu lồng tiếng
        </button>
      </div>
    </form>}
    {error && <p className="management-error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {snapshot?.jobs.map((job) => <article key={job.id} className="management-card">
      <h2>{job.name}</h2>
      <p>{stages[job.stage]} · {job.progress}%{job.voiceId && ` · ${dubVoices[job.voiceId]}`}</p>
      {job.error && <p className="management-error">{job.error}</p>}
      {activeStages.has(job.stage) && <div className="management-actions">
        <progress value={job.progress} max={100} aria-label="Tiến độ lồng tiếng" />
        <button type="button" className="secondary-button" disabled={busy}
          onClick={() => void run(() => window.mediaflow.cancelDub(job.id))}>Hủy</button>
      </div>}
      {!!job.warnings && <p>{job.warnings} đoạn thoại dài hơn khoảng phụ đề hoặc bắt đầu muộn. Hãy nghe lại kết quả trước khi sử dụng.</p>}
      {job.stage === 'completed' && <div className="dubbing-result">
        {job.videoUrl ? <video controls preload="metadata" src={job.videoUrl} /> :
          job.audioUrl && <audio controls preload="metadata" src={job.audioUrl} />}
        <div className="management-actions">
          {job.videoUrl && <button type="button" className="secondary-button" disabled={busy} onClick={() => save(job.id, 'video')}><Save /> Xuất MP4</button>}
          <button type="button" className="secondary-button" disabled={busy} onClick={() => save(job.id, 'audio')}><Save /> Xuất WAV</button>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => save(job.id, 'subtitles')}><Save /> Xuất SRT tiếng Việt</button>
        </div>
      </div>}
    </article>)}
  </section>;
}
