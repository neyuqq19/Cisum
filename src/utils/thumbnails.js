export function getCompactThumbnail(url) {
  if (!url || typeof url !== 'string') return url || '';

  // Rewrite high-resolution YouTube thumbnails to mqdefault (320x180)
  if (/^https?:\/\/i\.ytimg\.com\/vi\/[^/]+\/(hq720|maxresdefault|sddefault|hqdefault)\.jpg/i.test(url)) {
    return url.replace(/\/(hq720|maxresdefault|sddefault|hqdefault)\.jpg/i, '/mqdefault.jpg');
  }

  // Rewrite Unsplash w=400 thumbnails to w=160 for compact tiles
  if (url.includes('images.unsplash.com') && /[?&]w=400(&|$)/.test(url)) {
    return url.replace(/([?&])w=400(&|$)/, '$1w=160$2');
  }

  return url;
}
