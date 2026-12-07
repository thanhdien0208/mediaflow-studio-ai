const YOUTUBE_ID = /^[a-zA-Z0-9_-]{11}$/;

export function getYouTubeId(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] ?? null;
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else if (url.pathname.startsWith('/embed/') || url.pathname.startsWith('/shorts/')) {
        id = url.pathname.split('/').filter(Boolean)[1] ?? null;
      }
    }
    return id && YOUTUBE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const YOUTUBE_HOME = 'https://www.youtube.com/';
export const DEFAULT_DISCOVERY_QUERY = 'giải trí Việt Nam';

export function youtubeBrowsingUrl(input: string): string | null {
  try {
    const source = new URL(input.trim());
    if (!['http:', 'https:'].includes(source.protocol) || source.username || source.password || source.port) return null;
    const id = getYouTubeId(input);
    if (id) {
      const url = new URL('/watch', YOUTUBE_HOME);
      url.searchParams.set('v', id);
      const timestamp = source.searchParams.get('t');
      if (timestamp && /^(?:\d+|(?:\d+h)?(?:\d+m)?(?:\d+s)?)$/.test(timestamp)) url.searchParams.set('t', timestamp);
      return url.href;
    }

    if (!['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(source.hostname)) return null;
    const url = new URL(YOUTUBE_HOME);
    if (source.pathname === '/playlist') {
      const list = source.searchParams.get('list');
      if (!list || !/^[a-z0-9_-]{2,100}$/i.test(list)) return null;
      url.pathname = '/playlist';
      url.searchParams.set('list', list);
    } else if (/^\/(?:@[^/]+|channel\/[a-z0-9_-]+)(?:\/(?:featured|videos|shorts|streams|playlists))?\/?$/i.test(source.pathname)) {
      url.pathname = source.pathname;
    } else if (source.pathname !== '/') return null;
    return url.href;
  } catch {
    return null;
  }
}

export function youtubePageUrl(input: string): string {
  const link = youtubeBrowsingUrl(input);
  if (link) return link;
  const url = new URL('/results', YOUTUBE_HOME);
  url.searchParams.set('search_query', input.trim() || DEFAULT_DISCOVERY_QUERY);
  return url.href;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&playsinline=1`;
}
