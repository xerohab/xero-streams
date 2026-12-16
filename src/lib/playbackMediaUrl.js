// Uploaded MKVs hosted on the XeroStreams video server have server-generated
// H.264/AAC MP4 companions. Resolve only these trusted, unsigned media URLs.
export function resolvePlaybackMediaUrl(src) {
  if (typeof src !== 'string' || !src) return src;
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:' || url.hostname !== 'vids2.hab-lounge.com' ||
        url.port || url.username || url.password || url.search ||
        !/^\/(movies|tvshows)\//i.test(url.pathname) ||
        !/\.mkv$/i.test(url.pathname)) return src;
    url.pathname = url.pathname.replace(/\.mkv$/i, '.mp4');
    return url.href;
  } catch {
    return src;
  }
}
