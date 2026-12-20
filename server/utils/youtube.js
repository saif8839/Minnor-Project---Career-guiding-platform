const videoId = /^[A-Za-z0-9_-]{11}$/;
const youtubeHosts = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);

function youtubeEmbedUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let id = value.trim();
  if (!videoId.test(id)) {
    let url;
    try {
      url = new URL(id);
    } catch {
      return null;
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (url.hostname === 'youtu.be') {
      id = url.pathname.slice(1);
    } else if (youtubeHosts.has(url.hostname)) {
      if (url.pathname === '/watch' && url.searchParams.getAll('v').length === 1) {
        id = url.searchParams.get('v');
      } else {
        id = url.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})\/?$/)?.[1];
      }
    } else {
      return null;
    }
  }
  return id && videoId.test(id) ? `https://www.youtube.com/embed/${id}` : null;
}

module.exports = { youtubeEmbedUrl };
