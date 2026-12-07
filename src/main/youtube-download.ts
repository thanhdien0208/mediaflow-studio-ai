import { spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { accessSync, createReadStream, createWriteStream } from 'node:fs';
import { access, chmod, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { basename, delimiter, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { DownloadJob } from '../shared/types';
import { getYouTubeId } from '../shared/youtube';

type Kind = 'audio' | 'video';

const RELEASE_BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';
// FFmpeg Essentials cho Windows (giống Karaoke Audio Studio). Chỉ dùng trên win32.
const FFMPEG_ZIP_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip';
const FFMPEG_SHA_URL = FFMPEG_ZIP_URL + '.sha256';
const EXE_NAME = process.platform === 'win32' ? 'yt-dlp.exe' : process.platform === 'darwin' ? 'yt-dlp_macos' : 'yt-dlp';
const FFMPEG_NAME = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
const PROGRESS = /MFPROG\s+([\d.]+)%/;
const ERROR_LINE = /^ERROR:\s*(?:\[[^\]]+\]\s*)?(?:[A-Za-z0-9_-]{11}:\s*)?(.+)$/;
const SHA256 = /\b[a-f0-9]{64}\b/i;

function canonicalUrl(input: string): string {
  const id = getYouTubeId(input);
  if (!id) throw new Error('Đây không phải địa chỉ một video YouTube.');
  return `https://www.youtube.com/watch?v=${id}`;
}

/** Lấy mã SHA-256 của một tệp trong nội dung SHA2-256SUMS ("hash  tên-tệp" hoặc "hash *tên-tệp"). */
export function parseSha256(sumsText: string, fileName: string): string | null {
  for (const raw of sumsText.split('\n')) {
    const parts = raw.trim().split(/[ \t]+/);
    if (parts.length < 2) continue;
    const name = parts[parts.length - 1].replace(/^\*/, '');
    if (name.toLowerCase() === fileName.toLowerCase() && /^[a-f0-9]{64}$/i.test(parts[0])) {
      return parts[0].toLowerCase();
    }
  }
  return null;
}

/** Đọc mã SHA-256 đầu tiên từ tệp .sha256 dạng "hash" hoặc "hash  tên-tệp". */
export function parseSingleSha256(text: string): string | null {
  const match = SHA256.exec(text);
  return match ? match[0].toLowerCase() : null;
}

export function parseProgress(line: string): number | null {
  const match = PROGRESS.exec(line);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null;
}

/** Đổi dòng "ERROR: ..." của yt-dlp thành thông báo ngắn tiếng Việt cho lỗi thường gặp. */
export function parseError(line: string): string | null {
  const match = ERROR_LINE.exec(line.trim());
  if (!match) return null;
  const text = match[1].trim();
  const lower = text.toLowerCase();
  if (lower.includes('private video')) return 'Video ở chế độ riêng tư, không tải được.';
  if (lower.includes('sign in') || lower.includes('confirm you') || lower.includes('age')) return 'YouTube yêu cầu đăng nhập/xác minh tuổi cho video này nên không tải được.';
  if (lower.includes('copyright') || lower.includes('blocked')) return 'Video bị chặn (bản quyền hoặc khu vực) nên không tải được.';
  if (lower.includes('unavailable')) return 'Video không còn khả dụng.';
  if (lower.includes('http error 403') || lower.includes('http error 429')) return 'YouTube từ chối yêu cầu tải. Hãy bấm "Cập nhật công cụ tải" rồi thử lại.';
  if (lower.includes('unable to download') || lower.includes('getaddrinfo') || lower.includes('timed out')) return 'Lỗi mạng khi tải. Kiểm tra kết nối rồi thử lại.';
  return text.length > 160 ? text.slice(0, 160) + '…' : text;
}

export function buildArguments(url: string, workFolder: string, kind: Kind, ffmpeg: string | null): string[] {
  const format = kind === 'audio'
    ? 'ba[ext=m4a]/ba/b'
    : ffmpeg
      // MP4 chỉ là vỏ chứa; khóa avc1 + mp4a để trình phát HTML5/Windows chắc chắn phát được hình.
      ? 'bv[height<=1080][ext=mp4][vcodec^=avc1]+ba[ext=m4a][acodec^=mp4a]/b[height<=1080][ext=mp4][vcodec^=avc1][acodec^=mp4a]/b[ext=mp4][vcodec^=avc1][acodec^=mp4a]'
      : 'b[height<=720][ext=mp4][vcodec^=avc1][acodec^=mp4a]/b[ext=mp4][vcodec^=avc1][acodec^=mp4a]/b[ext=mp4]';

  const args = [
    '--ignore-config', '--no-playlist', '--no-warnings', '--no-mtime', '--windows-filenames',
    '--newline', '--socket-timeout', '20', '--retries', '3',
    '--progress-template', 'download:MFPROG %(progress._percent_str)s',
    '-f', format,
    '-o', join(workFolder, '%(title).150B.%(ext)s'),
  ];
  if (ffmpeg) args.push('--ffmpeg-location', ffmpeg);
  if (kind === 'video' && ffmpeg) args.push('--merge-output-format', 'mp4');
  args.push('--', url);
  return args;
}

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex').toLowerCase();
}

async function fetchText(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal, redirect: 'follow' });
  if (!response.ok) throw new Error(`Máy chủ trả về HTTP ${response.status}.`);
  return response.text();
}

async function fetchToFile(url: string, path: string, signal: AbortSignal, onProgress?: (fraction: number) => void): Promise<void> {
  const response = await fetch(url, { signal, redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Không tải được (HTTP ${response.status}).`);
  const total = Number(response.headers.get('content-length')) || 0;
  let done = 0;
  const body = response.body as unknown as AsyncIterable<Uint8Array>;
  await pipeline(async function* () {
    for await (const chunk of body) {
      done += chunk.byteLength;
      if (total > 0 && onProgress) onProgress(Math.min(1, done / total));
      yield chunk;
    }
  }, createWriteStream(path));
}

/** Tìm ffmpeg cạnh công cụ hoặc trong PATH. */
export function findFfmpeg(toolsFolder: string): string | null {
  const local = join(toolsFolder, FFMPEG_NAME);
  // Đồng bộ: dùng trong vòng dựng tham số; bỏ qua nếu lỗi.
  try { accessSync(local); return local; } catch { /* không có cạnh công cụ */ }
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir.replace(/^"|"$/g, ''), FFMPEG_NAME);
    try { accessSync(candidate); return candidate; } catch { /* thử tiếp */ }
  }
  return null;
}

type Entry = { job: DownloadJob; controller: AbortController; path?: string };

/**
 * Tải thẳng video/nhạc YouTube về máy bằng yt-dlp (mã nguồn mở, giấy phép Unlicense) — mô phỏng cách
 * "Karaoke Audio Studio" làm: KHÔNG đóng gói sẵn công cụ, chỉ tải yt-dlp về khi người dùng đồng ý và kiểm tra
 * SHA-256 theo tệp SHA2-256SUMS của chính bản phát hành. Địa chỉ luôn dựng lại từ mã video và chỉ truyền qua
 * mảng tham số (không qua shell). Chỉ dùng cho nội dung bạn có quyền tải.
 */
export class YouTubeDownloads {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly toolsFolder: string) {}

  private get exePath() { return join(this.toolsFolder, EXE_NAME); }

  async toolInstalled(): Promise<boolean> {
    try {
      const info = await stat(this.exePath);
      return info.isFile() && info.size > 1_000_000;
    } catch { return false; }
  }

  hasFfmpeg(): boolean { return findFfmpeg(this.toolsFolder) !== null; }

  list(): DownloadJob[] {
    return [...this.entries.values()].map((entry) => ({ ...entry.job })).reverse();
  }

  filePath(id: string): string | undefined { return this.entries.get(id)?.path; }

  cancel(id: string) { this.entries.get(id)?.controller.abort(); }

  stop() { for (const entry of this.entries.values()) entry.controller.abort(); }

  private busy(): boolean {
    return [...this.entries.values()].some((entry) => entry.job.state === 'downloading');
  }

  /** Tải yt-dlp (một lần) và kiểm tra SHA-256. Ném lỗi nếu tệp không khớp mã băm. */
  async ensureInstalled(signal: AbortSignal, onProgress?: (fraction: number) => void): Promise<void> {
    if (await this.toolInstalled()) return;
    if (process.platform !== 'win32' && process.platform !== 'darwin') {
      throw new Error('Tự cài yt-dlp chỉ hỗ trợ Windows và macOS. Hãy cài yt-dlp vào PATH rồi thử lại.');
    }
    await mkdir(this.toolsFolder, { recursive: true });
    const part = this.exePath + '.part';
    try {
      const sums = await fetchText(RELEASE_BASE + 'SHA2-256SUMS', signal);
      const expected = parseSha256(sums, EXE_NAME);
      if (!expected) throw new Error('Không đọc được mã kiểm tra (SHA-256) của công cụ tải.');
      await fetchToFile(RELEASE_BASE + EXE_NAME, part, signal, onProgress);
      const actual = await sha256File(part);
      if (actual !== expected) throw new Error('Công cụ tải về không khớp mã kiểm tra (SHA-256) nên đã bị hủy để an toàn.');
      if (process.platform !== 'win32') await chmod(part, 0o755);
      await rename(part, this.exePath);
    } catch (error) {
      await rm(part, { force: true }).catch(() => {});
      throw error;
    }
  }

  /** Tải bản FFmpeg Essentials cho Windows (chỉ ffmpeg.exe), kiểm tra SHA-256. Trả về thông báo kết quả. */
  async ensureFfmpeg(signal: AbortSignal, onProgress?: (fraction: number) => void): Promise<string> {
    if (this.hasFfmpeg()) return 'FFmpeg đã sẵn sàng.';
    if (process.platform !== 'win32') {
      throw new Error('Tự tải FFmpeg chỉ hỗ trợ Windows. Trên macOS hãy cài FFmpeg vào PATH (ví dụ: brew install ffmpeg).');
    }
    await mkdir(this.toolsFolder, { recursive: true });
    const archive = join(this.toolsFolder, 'ffmpeg-essentials.zip.part');
    const target = join(this.toolsFolder, FFMPEG_NAME);
    const extractDir = join(this.toolsFolder, '.ffmpeg-extract');
    try {
      const sums = await fetchText(FFMPEG_SHA_URL, signal);
      const expected = parseSingleSha256(sums);
      if (!expected) throw new Error('Không đọc được mã kiểm tra SHA-256 của FFmpeg.');
      await fetchToFile(FFMPEG_ZIP_URL, archive, signal, onProgress);
      const actual = await sha256File(archive);
      if (actual !== expected) throw new Error('FFmpeg tải về không khớp mã kiểm tra SHA-256 nên đã bị hủy để an toàn.');
      await rm(extractDir, { recursive: true, force: true }).catch(() => {});
      await mkdir(extractDir, { recursive: true });
      // Windows 10 (1803+) có sẵn tar (libarchive) đọc được .zip.
      await run('tar', ['-xf', archive, '-C', extractDir], signal);
      const found = await findFile(extractDir, FFMPEG_NAME);
      if (!found) throw new Error('Gói FFmpeg không chứa ffmpeg.exe như mong đợi.');
      await rename(found, target).catch(async () => {
        // rename giữa ổ/đường dẫn khác: sao chép bằng pipeline.
        await pipeline(createReadStream(found), createWriteStream(target));
      });
      return 'Đã tải FFmpeg. Video sẽ được tải ở chất lượng cao hơn.';
    } finally {
      await rm(archive, { force: true }).catch(() => {});
      await rm(extractDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  async updateTool(signal: AbortSignal): Promise<string> {
    if (!await this.toolInstalled()) throw new Error('Chưa cài công cụ tải.');
    const { code, output } = await run(this.exePath, ['-U'], signal);
    if (code !== 0) throw new Error('Không cập nhật được công cụ tải: ' + output.trim().slice(-200));
    return /up to date/i.test(output) ? 'Công cụ tải đã là bản mới nhất.' : 'Đã cập nhật công cụ tải.';
  }

  /** Tạo job và chạy nền (cài công cụ nếu chưa có, rồi tải). Trả về bản sao job ban đầu. */
  start(url: string, kind: Kind, folder: string): DownloadJob {
    if (this.busy()) throw new Error('Đang tải một video. Hãy đợi hoặc hủy tác vụ hiện tại.');
    const canonical = canonicalUrl(url);
    const id = randomUUID();
    const job: DownloadJob = {
      id, source: 'youtube', state: 'downloading', bytes: 0, total: null, percent: 0,
      name: kind === 'audio' ? 'Âm thanh YouTube' : 'Video YouTube',
      step: 'Đang chuẩn bị…',
    };
    const controller = new AbortController();
    const entry: Entry = { job, controller };
    this.entries.set(id, entry);
    void this.run(entry, canonical, kind, folder);
    return { ...job };
  }

  private async run(entry: Entry, url: string, kind: Kind, folder: string): Promise<void> {
    const { job, controller } = entry;
    const signal = controller.signal;
    const deadline = setTimeout(() => controller.abort(new Error('Vượt thời gian tải tối đa 60 phút.')), 60 * 60 * 1000);
    const work = join(folder, '.mediaflow-dl-' + job.id.slice(0, 8));
    try {
      if (!await this.toolInstalled()) {
        job.step = 'Đang tải công cụ tải (một lần duy nhất)…';
        await this.ensureInstalled(signal, (fraction) => { job.percent = Math.round(fraction * 100); });
        job.percent = 0;
      }
      job.step = kind === 'audio' ? 'Đang tải nhạc…' : 'Đang tải video…';
      await mkdir(folder, { recursive: true });
      await mkdir(work, { recursive: true });
      const args = buildArguments(url, work, kind, findFfmpeg(this.toolsFolder));
      let lastError: string | null = null;
      const { code } = await run(this.exePath, args, signal, (line) => {
        const percent = parseProgress(line);
        if (percent !== null) job.percent = Math.round(percent);
        const error = parseError(line);
        if (error) lastError = error;
      });
      if (code !== 0) throw new Error(lastError ?? `Công cụ tải báo lỗi (mã ${code}).`);
      const file = await largestFile(work);
      if (!file) throw new Error('Tải xong nhưng không thấy tệp kết quả.');
      const final = await uniquePath(folder, basename(file));
      await rename(file, final).catch(async () => {
        await pipeline(createReadStream(file), createWriteStream(final));
      });
      entry.path = final;
      job.name = basename(final);
      job.percent = 100;
      job.state = 'completed';
      job.step = undefined;
    } catch (error) {
      const reason = signal.aborted ? signal.reason : error;
      job.state = (reason as Error)?.name === 'AbortError' ? 'canceled' : 'failed';
      if (job.state === 'failed') job.error = reason instanceof Error ? reason.message : 'Không thể tải video.';
      job.step = undefined;
    } finally {
      clearTimeout(deadline);
      await rm(work, { recursive: true, force: true }).catch(() => {});
    }
  }
}

async function findFile(dir: string, name: string): Promise<string | null> {
  const lower = name.toLowerCase();
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, item.name);
    if (item.isDirectory()) {
      const nested = await findFile(full, name);
      if (nested) return nested;
    } else if (item.name.toLowerCase() === lower) {
      return full;
    }
  }
  return null;
}

async function largestFile(dir: string): Promise<string | null> {
  let best: { path: string; size: number } | null = null;
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (!item.isFile()) continue;
    if (item.name.endsWith('.part') || item.name.endsWith('.ytdl')) continue;
    const size = (await stat(join(dir, item.name))).size;
    if (!best || size > best.size) best = { path: join(dir, item.name), size };
  }
  return best?.path ?? null;
}

async function uniquePath(folder: string, fileName: string): Promise<string> {
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot > 0 ? fileName.slice(dot) : '';
  for (let counter = 0; counter < 1000; counter++) {
    const candidate = join(folder, counter ? `${stem} (${counter})${ext}` : fileName);
    if (!await exists(candidate)) return candidate;
  }
  throw new Error('Không thể chọn tên tệp chưa tồn tại trong thư mục.');
}

function run(exe: string, args: string[], signal: AbortSignal, onLine?: (line: string) => void): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const stdout = createInterface({ input: child.stdout });
    const stderr = createInterface({ input: child.stderr });
    stdout.on('line', (line) => { output = (output + line + '\n').slice(-65536); onLine?.(line); });
    stderr.on('line', (line) => { output = (output + line + '\n').slice(-65536); onLine?.(line); });
    child.once('error', (error) => reject((error as NodeJS.ErrnoException).code === 'ENOENT'
      ? new Error('Không tìm thấy công cụ cần dùng.')
      : error));
    child.once('close', (code) => resolve({ code: code ?? 0, output }));
  });
}
