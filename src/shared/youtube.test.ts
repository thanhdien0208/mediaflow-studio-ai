import { describe, expect, it } from 'vitest';
import { getYouTubeId, youtubeEmbedUrl, youtubePageUrl } from './youtube';

describe('YouTube URL parser', () => {
  it('parses official watch, short and embed forms', () => {
    expect(getYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(getYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=3')).toBe('dQw4w9WgXcQ');
    expect(getYouTubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('rejects lookalike domains and invalid ids', () => {
    expect(getYouTubeId('https://youtube.example/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(getYouTubeId('not a url')).toBeNull();
  });

  it('uses privacy enhanced embed', () => {
    expect(youtubeEmbedUrl('dQw4w9WgXcQ')).toContain('youtube-nocookie.com');
  });
});

describe('YouTube browser destinations', () => {
  it('opens a public video list when the app starts', () => {
    const url = new URL(youtubePageUrl(''));
    expect(url.origin).toBe('https://www.youtube.com');
    expect(url.pathname).toBe('/results');
    expect(url.searchParams.get('search_query')).toBeTruthy();
  });

  it('keeps search text from changing the destination', () => {
    const search = 'nhạc & https://example.org/#s';
    const url = new URL(youtubePageUrl(search));
    expect(url.pathname).toBe('/results');
    expect(url.searchParams.get('search_query')).toBe(search);
  });

  it('opens video, playlist, and channel links on YouTube', () => {
    expect(youtubePageUrl('https://youtu.be/dQw4w9WgXcQ?t=15')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=15');
    expect(youtubePageUrl('https://m.youtube.com/playlist?list=PLexample')).toBe('https://www.youtube.com/playlist?list=PLexample');
    expect(youtubePageUrl('https://www.youtube.com/@YouTube/videos')).toBe('https://www.youtube.com/@YouTube/videos');
  });
});
