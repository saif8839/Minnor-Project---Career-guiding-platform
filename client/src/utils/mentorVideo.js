// Even if a stale or unexpected API response supplies a URL, never use it as an iframe src.
export function mentorEmbedUrl(value) {
  if (typeof value !== 'string') return null;
  const match = /^https:\/\/www\.youtube\.com\/embed\/([A-Za-z0-9_-]{11})$/.exec(value);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}
