import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, realpath, rm, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { app, dialog, type BrowserWindow } from 'electron';
import { z } from 'zod';
import type { DubFile, DubInput, DubJob, DubOutput, DubRequest, DubSnapshot } from '../shared/types';

const revision = '5e4b520355a5540b3516a5e219af4607fafde54b';
const workerEvent = z.object({
  stage: z.enum(['translating', 'synthesizing', 'completed', 'failed']),
  progress: z.number().int().min(0).max(100).optional(),
  warnings: z.number().int().nonnegative().optional(),
  error: z.string().max(400).optional(),
});
const outputs = { audio: 'dub.wav', subtitles: 'dub.vi.srt', video: 'dub.vi.mp4' } as const;
const inputTypes = { subtitles: ['srt', 'vtt'], video: ['mp4'] };

export class Dubbing {
  private readonly files = new Map<string, DubFile & { kind: DubInput; path: string }>();
  private readonly jobs = new Map<string, DubJob>();
  private task?: { id: string; controller: AbortController; finished: Promise<void> };

  private get runtime() {
    return process.env.MEDIAFLOW_DUB_RUNTIME || join(app.getPath('appData'), 'MediaFlow Studio AI', 'dubbing-runtime');
  }

  private get python() {
    return process.platform === 'win32' ? join(this.runtime, 'Scripts', 'python.exe') : join(this.runtime, 'bin', 'python');
  }

  private get worker() {
    return app.isPackaged
      ? join(process.resourcesPath, 'dubbing', 'worker.py')
      : join(app.getAppPath(), 'workers', 'dubbing', 'worker.py');
  }

  private async ready() {
    try {
      await Promise.all([this.python, this.worker, join(this.runtime, `ready-${revision}`)].map((path) => access(path)));
      return true;
    } catch {
      return false;
    }
  }

  // Môi trường dubbing hiện chỉ có bản provisioning cho Windows x64
  // (requirements-win-x64.lock, setup-dubbing.ps1). Trên nền tảng khác,
  // tính năng hiển thị "đang phát triển".
  private get supported() {
    return process.platform === 'win32';
  }

  async snapshot(): Promise<DubSnapshot> {
    const supported = this.supported;
    return { supported, ready: supported && await this.ready(), jobs: [...this.jobs.values()].reverse() };
  }

  async choose(window: BrowserWindow, kind: DubInput): Promise<DubFile | null> {
    const result = await dialog.showOpenDialog(window, {
      title: kind === 'subtitles' ? 'Chọn phụ đề SRT hoặc VTT' : 'Chọn video MP4 có quyền xử lý',
      properties: ['openFile'],
      filters: [{ name: kind === 'subtitles' ? 'Phụ đề' : 'Video MP4', extensions: inputTypes[kind] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const path = await realpath(result.filePaths[0]);
    const extension = extname(path).slice(1).toLowerCase();
    const info = await stat(path);
    if (!inputTypes[kind].includes(extension) || !info.isFile() || info.size <= 0
        || info.size > (kind === 'subtitles' ? 1024 ** 2 : 2 * 1024 ** 3)) {
      throw new Error('Tệp rỗng, sai định dạng hoặc vượt giới hạn kích thước.');
    }
    const id = randomUUID();
    const name = basename(path);
    this.files.set(id, { id, name, kind, path });
    return { id, name };
  }

  async start(request: DubRequest) {
    if (!this.supported) throw new Error('AI Dubbing đang được phát triển cho nền tảng này.');
    if (!await this.ready()) throw new Error('Cần chuẩn bị VideoDubber và mô hình local trước.');
    const subtitles = this.files.get(request.subtitlesId);
    const video = request.videoId ? this.files.get(request.videoId) : undefined;
    if (subtitles?.kind !== 'subtitles' || (request.videoId && video?.kind !== 'video')) {
      throw new Error('Hãy chọn lại tệp local từ hộp thoại ứng dụng.');
    }
    if (this.task) throw new Error('Đang có một tác vụ AI chạy.');
    const job: DubJob = { id: randomUUID(), name: video?.name ?? subtitles.name, voiceId: request.voiceId, stage: 'preparing', progress: 0 };
    const controller = new AbortController();
    this.jobs.set(job.id, job);
    this.task = { id: job.id, controller, finished: this.run(job, subtitles.path, video?.path, request.language, controller) };
  }

  cancel(id: string) {
    if (this.task?.id === id) this.task.controller.abort();
  }

  stop() {
    const task = this.task;
    task?.controller.abort();
    return task?.finished;
  }

  private folder(id: string) { return join(app.getPath('userData'), 'dubbing', id); }

  private async run(job: DubJob, subtitles: string, video: string | undefined, language: DubRequest['language'], controller: AbortController) {
    const deadline = setTimeout(() => controller.abort(new Error('Tác vụ dubbing vượt quá 45 phút.')), 45 * 60 * 1000);
    const work = this.folder(job.id);
    const audio = join(work, outputs.audio);
    const movie = join(work, outputs.video);
    const signal = controller.signal;
    try {
      let includeOriginal = false;
      let videoDuration = 0;
      if (video) {
        const probe = await this.tool('ffprobe', [
          '-v', 'error', '-protocol_whitelist', 'file', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', video,
        ], signal);
        const metadata = z.object({
          streams: z.array(z.object({ codec_type: z.string() })), format: z.object({ duration: z.coerce.number().positive().max(1800) }),
        }).parse(JSON.parse(probe));
        if (!metadata.streams.some((stream) => stream.codec_type === 'video')) throw new Error('Tệp MP4 không có đường hình.');
        videoDuration = metadata.format.duration;
        includeOriginal = metadata.streams.some((stream) => stream.codec_type === 'audio');
        // Test availability before starting expensive synthesis.
        await this.tool('ffmpeg', ['-version'], signal);
      }
      await mkdir(work, { recursive: true });
      const warnings = await this.runWorker(job, work, subtitles, language, signal);
      if (video) {
        job.stage = 'mixing';
        job.progress = 96;
        const audioDuration = Number((await this.tool('ffprobe', [
          '-v', 'error', '-protocol_whitelist', 'file', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio,
        ], signal)).trim());
        if (!Number.isFinite(audioDuration) || audioDuration > videoDuration + 0.05) {
          throw new Error('Bản lồng tiếng hoặc phụ đề dài hơn video. Kiểm tra mốc thời gian rồi chạy lại.');
        }
        const mapping = includeOriginal
          ? ['-filter_complex', '[0:a:0]volume=0.15[bed];[1:a:0]apad[voice];[bed][voice]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.95[out]', '-map', '[out]']
          : ['-map', '1:a:0', '-af', 'apad'];
        await this.tool('ffmpeg', [
          '-nostdin', '-hide_banner', '-loglevel', 'error', '-n', '-protocol_whitelist', 'file', '-i', video,
          '-protocol_whitelist', 'file', '-i', audio, '-map', '0:v:0', ...mapping,
          '-c:v', 'copy', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', movie,
        ], signal);
        if ((await stat(movie)).size === 0) throw new Error('Không xuất được video lồng tiếng.');
        job.videoUrl = pathToFileURL(movie).href;
      }
      job.audioUrl = pathToFileURL(audio).href;
      job.warnings = warnings;
      job.stage = 'completed';
      job.progress = 100;
    } catch (error) {
      const cause = signal.aborted ? signal.reason : error;
      job.stage = cause?.name === 'AbortError' ? 'canceled' : 'failed';
      if (job.stage === 'failed') job.error = cause instanceof Error ? cause.message : 'Lồng tiếng thất bại.';
      await rm(work, { recursive: true, force: true }).catch(() => {});
    } finally {
      clearTimeout(deadline);
      this.task = undefined;
    }
  }

  private runWorker(job: DubJob, work: string, subtitles: string, language: DubRequest['language'], signal: AbortSignal) {
    return new Promise<number>((resolve, reject) => {
      const child = spawn(this.python, ['-I', '-X', 'utf8', this.worker], {
        stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, signal, cwd: work,
      });
      let result: number | undefined;
      let failure: string | undefined;
      const lines = createInterface({ input: child.stdout });
      lines.on('line', (line) => {
        try {
          const event = workerEvent.parse(JSON.parse(line));
          if (event.stage === 'completed') result = event.warnings ?? 0;
          else if (event.stage === 'failed') failure = event.error;
          else {
            job.stage = event.stage;
            job.progress = event.progress ?? job.progress;
          }
        } catch { /* only explicit, valid completion is accepted */ }
      });
      child.stderr.resume();
      child.stdin.on('error', () => {});
      child.once('error', (error) => { failure ??= error.message; });
      child.once('close', (code) => {
        if (code === 0 && result !== undefined) resolve(result);
        else reject(new Error(failure ?? 'Worker VideoDubber dừng trước khi có kết quả.'));
      });
      child.stdin.end(JSON.stringify({ runtime: this.runtime, work, subtitles, language, voiceId: job.voiceId }) + '\n');
    });
  }

  private tool(name: 'ffmpeg' | 'ffprobe', args: string[], signal: AbortSignal) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(name, args, { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      let failure = '';
      child.stdout.on('data', (data) => { output = (output + data).slice(-65536); });
      child.stderr.on('data', (data) => { failure = (failure + data).slice(-600); });
      child.once('error', (error) => {
        failure ||= (error as NodeJS.ErrnoException).code === 'ENOENT'
          ? 'Cần FFmpeg và FFprobe trong PATH để xuất video MP4.'
          : error.message;
      });
      child.once('close', (code) => {
        if (code === 0) resolve(output);
        else reject(new Error(failure.trim() || `${name} xử lý thất bại.`));
      });
    });
  }

  async export(window: BrowserWindow, id: string, output: DubOutput) {
    const job = this.jobs.get(id);
    if (job?.stage !== 'completed' || (output === 'video' && !job.videoUrl)) throw new Error('Đầu ra chưa sẵn sàng.');
    const extension = extname(outputs[output]).slice(1);
    const result = await dialog.showSaveDialog(window, {
      title: 'Lưu bản lồng tiếng', defaultPath: outputs[output],
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    });
    if (result.canceled || !result.filePath) return false;
    await copyFile(join(this.folder(id), outputs[output]), result.filePath, constants.COPYFILE_EXCL);
    return true;
  }
}
