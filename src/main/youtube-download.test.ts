import { describe, expect, it } from 'vitest';
import { buildArguments, parseError, parseProgress, parseSha256, parseSingleSha256 } from './youtube-download';

describe('parseSha256', () => {
  const sums = [
    '11112222333344445555666677778888aaaabbbbccccddddeeeeffff00001111  yt-dlp',
    'aaaa2222333344445555666677778888aaaabbbbccccddddeeeeffff00009999 *yt-dlp.exe',
  ].join('\n');

  it('matches a filename case-insensitively and strips a leading asterisk', () => {
    expect(parseSha256(sums, 'yt-dlp.exe')).toBe('aaaa2222333344445555666677778888aaaabbbbccccddddeeeeffff00009999');
  });

  it('returns null when the filename is absent', () => {
    expect(parseSha256(sums, 'ffmpeg.exe')).toBeNull();
  });
});

describe('parseSingleSha256', () => {
  it('reads the first hash from a .sha256 file', () => {
    expect(parseSingleSha256('ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef0123456789  ffmpeg.zip'))
      .toBe('abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789');
  });

  it('returns null without a hash', () => {
    expect(parseSingleSha256('no hash here')).toBeNull();
  });
});

describe('parseProgress', () => {
  it('reads the percentage from a yt-dlp progress line', () => {
    expect(parseProgress('MFPROG  12.3%')).toBeCloseTo(12.3);
  });

  it('clamps and ignores non-progress lines', () => {
    expect(parseProgress('MFPROG 140.0%')).toBe(100);
    expect(parseProgress('[download] Destination: video.mp4')).toBeNull();
  });
});

describe('parseError', () => {
  it('maps common YouTube errors to short Vietnamese messages', () => {
    expect(parseError('ERROR: [youtube] abcdefghijk: Private video. Sign in to view'))
      .toBe('Video ở chế độ riêng tư, không tải được.');
    expect(parseError('ERROR: HTTP Error 429: Too Many Requests')).toContain('từ chối');
  });

  it('ignores lines that are not errors', () => {
    expect(parseError('[download] 50% of 10MiB')).toBeNull();
  });
});

describe('buildArguments', () => {
  it('downloads a single m4a stream for audio and never merges', () => {
    const args = buildArguments('https://www.youtube.com/watch?v=abcdefghijk', '/work', 'audio', null);
    expect(args).toContain('ba[ext=m4a]/ba/b');
    expect(args).not.toContain('--merge-output-format');
    expect(args).not.toContain('--ffmpeg-location');
    expect(args.at(-1)).toBe('https://www.youtube.com/watch?v=abcdefghijk');
    expect(args.at(-2)).toBe('--');
  });

  it('uses a progressive format without ffmpeg', () => {
    const args = buildArguments('https://youtu.be/abcdefghijk', '/work', 'video', null);
    expect(args.join(' ')).toContain('height<=720');
    expect(args).not.toContain('--merge-output-format');
  });

  it('merges high-quality streams and locates ffmpeg when available', () => {
    const args = buildArguments('https://youtu.be/abcdefghijk', '/work', 'video', '/tools/ffmpeg');
    expect(args.join(' ')).toContain('height<=1080');
    expect(args).toContain('--merge-output-format');
    expect(args).toContain('--ffmpeg-location');
    expect(args).toContain('/tools/ffmpeg');
  });
});
