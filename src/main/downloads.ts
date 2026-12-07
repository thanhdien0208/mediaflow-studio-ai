import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { open, link, unlink } from 'node:fs/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList } from 'node:net';
import { basename, extname, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { DownloadJob } from '../shared/types';

type DownloadKind = 'audio' | 'video';
const limit = 2 * 1024 ** 3;
const formats: Record<DownloadKind, Record<string, string>> = {
  audio: { 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/flac': '.flac', 'audio/ogg': '.ogg', 'audio/webm': '.webm', 'audio/opus': '.opus' },
  video: { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov', 'video/x-matroska': '.mkv', 'video/ogg': '.ogv' },
};
const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) {
  blocked.addSubnet(address, prefix, 'ipv6');
}
const globalIPv6 = new BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');

export function validateDownloadUrl(input: string): URL {
  const url = URL.parse(input);
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) {
    throw new Error('Nhập URL tệp HTTP(S) công khai với cổng mặc định.');
  }
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  if (['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'googlevideo.com'].some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    throw new Error('Hãy dùng tùy chọn tải chính thức trên YouTube khi video đủ điều kiện.');
  }
  return url;
}

async function responseFor(url: URL, signal: AbortSignal, redirects = 0): Promise<{ response: IncomingMessage; url: URL }> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some(({ address, family }) => family === 4
    ? blocked.check(address, 'ipv4')
    : !globalIPv6.check(address, 'ipv6') || blocked.check(address, 'ipv6'))) {
    throw new Error('Địa chỉ mạng nội bộ hoặc đặc biệt không được hỗ trợ.');
  }
  const pinned = addresses.find(({ family }) => family === 4) ?? addresses[0];
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(url, {
      agent: false,
      signal,
      family: pinned.family,
      lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
    }, resolve);
    req.once('error', reject);
    req.setTimeout(30_000, () => req.destroy(new Error('Máy chủ không phản hồi trong 30 giây.')));
    req.end();
  });
  const code = response.statusCode ?? 0;
  if ([301, 302, 303, 307, 308].includes(code) && response.headers.location) {
    response.destroy();
    if (redirects >= 5) throw new Error('URL chuyển hướng quá nhiều lần.');
    const next = validateDownloadUrl(new URL(response.headers.location, url).href);
    if (url.protocol === 'https:' && next.protocol !== 'https:') throw new Error('Máy chủ chuyển từ HTTPS sang HTTP.');
    return responseFor(next, signal, redirects + 1);
  }
  if (code !== 200) {
    response.destroy();
    throw new Error(`Máy chủ trả về HTTP ${code}.`);
  }
  return { response, url };
}

function fileStem(url: URL) {
  const last = url.pathname.split('/').at(-1) ?? '';
  let decoded = last;
  try { decoded = decodeURIComponent(last); } catch { /* use the encoded name */ }
  const stem = basename(decoded, extname(decoded))
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '_')
    .trim().replace(/[. ]+$/, '').slice(0, 90);
  return !stem || /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(stem) ? 'mediaflow' : stem;
}

export class Downloads {
  private readonly jobs = new Map<string, DownloadJob>();
  private readonly paths = new Map<string, string>();
  private readonly active = new Map<string, AbortController>();

  list() { return [...this.jobs.values()].reverse(); }

  start(url: URL, kind: DownloadKind, folder: string): DownloadJob {
    if (this.active.size >= 2) throw new Error('Đang tải 2 tệp. Hãy đợi hoặc hủy một tác vụ.');
    const id = randomUUID();
    const job: DownloadJob = { id, name: fileStem(url), state: 'downloading', bytes: 0, total: null };
    const controller = new AbortController();
    this.jobs.set(id, job);
    this.active.set(id, controller);
    void this.run(job, url, kind, folder, controller);
    return { ...job };
  }

  cancel(id: string) { this.active.get(id)?.abort(); }

  stop() { for (const controller of this.active.values()) controller.abort(); }

  filePath(id: string) { return this.paths.get(id); }

  private async run(job: DownloadJob, source: URL, kind: DownloadKind, folder: string, controller: AbortController) {
    const deadline = setTimeout(() => controller.abort(new Error('Vượt thời gian tải tối đa 60 phút.')), 60 * 60 * 1000);
    const part = join(folder, `.mediaflow-${job.id}.part`);
    let ownsPart = false;
    let body: IncomingMessage | undefined;
    try {
      const { response, url } = await responseFor(source, controller.signal);
      body = response;
      const mime = response.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() ?? '';
      const extension = Object.hasOwn(formats[kind], mime) ? formats[kind][mime] : undefined;
      if (!extension) throw new Error(`Tệp không thuộc định dạng ${kind} được hỗ trợ (${mime || 'thiếu Content-Type'}).`);
      const size = Number(response.headers['content-length']);
      if (size > limit) throw new Error('Tệp vượt giới hạn 2 GB.');
      job.total = Number.isSafeInteger(size) && size >= 0 ? size : null;
      const stem = fileStem(url);
      job.name = stem + extension;
      const file = await open(part, 'wx');
      ownsPart = true;
      const progress = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          job.bytes += chunk.length;
          if (job.bytes > limit) callback(new Error('Tệp vượt giới hạn 2 GB.'));
          else callback(null, chunk);
        },
      });
      await pipeline(response, progress, file.createWriteStream(), { signal: controller.signal });
      if (!job.bytes || (job.total !== null && job.bytes !== job.total)) throw new Error('Tệp rỗng hoặc tải chưa đủ dữ liệu.');
      for (let counter = 0; counter < 1000; counter++) {
        controller.signal.throwIfAborted();
        const name = counter ? `${stem} (${counter})${extension}` : job.name;
        const path = join(folder, name);
        try {
          await link(part, path);
          this.paths.set(job.id, path);
          job.name = name;
          job.state = 'completed';
          return;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        }
      }
      throw new Error('Không thể chọn tên tệp chưa tồn tại trong thư mục.');
    } catch (error) {
      const reason = controller.signal.aborted ? controller.signal.reason : error;
      job.state = reason?.name === 'AbortError' ? 'canceled' : 'failed';
      if (job.state === 'failed') job.error = reason instanceof Error ? reason.message : 'Không thể tải tệp.';
    } finally {
      body?.destroy();
      if (ownsPart) await unlink(part).catch(() => {});
      clearTimeout(deadline);
      this.active.delete(job.id);
    }
  }
}
