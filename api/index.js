// Vercel Serverless Function / Universal API handler for Cisum

function parseDurationStr(str) {
  if (!str) return 210;
  const parts = str.split(':').map(Number);
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  return 210;
}

function formatDurationSec(secs) {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

async function searchYouTubeDirect(query) {
  const res = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(query), {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7'
    }
  });

  const html = await res.text();
  const match = html.match(/var ytInitialData = ({.*?});<\/script>/s) || html.match(/ytInitialData\s*=\s*({.+?});/s);
  if (!match) return [];

  const data = JSON.parse(match[1]);
  const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];
  
  const videos = [];
  for (const item of contents) {
    const v = item.videoRenderer;
    if (v && v.videoId) {
      const durStr = v.lengthText?.simpleText || '3:30';
      const durSec = parseDurationStr(durStr);
      
      let thumb = `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
      if (v.thumbnail?.thumbnails?.length) {
        thumb = v.thumbnail.thumbnails[v.thumbnail.thumbnails.length - 1].url;
      }

      videos.push({
        id: v.videoId,
        title: v.title?.runs?.map(r => r.text).join('') || 'Bài hát YouTube',
        artist: v.ownerText?.runs?.[0]?.text || 'YouTube Music',
        duration: durSec,
        durationStr: durStr,
        thumbnail: thumb,
        url: `https://www.youtube.com/watch?v=${v.videoId}`
      });
    }
  }

  return videos;
}

async function fetchAllSpotifyTracksWithApi(playlistId, clientId, clientSecret) {
  const authHeader = Buffer.from(`${clientId.trim()}:${clientSecret.trim()}`).toString('base64');
  
  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });

  if (!tokenRes.ok) {
    throw new Error('Spotify Client ID hoặc Client Secret không đúng. Vui lòng kiểm tra lại!');
  }

  const tokenData = await tokenRes.json();
  const token = tokenData.access_token;

  const plRes = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!plRes.ok) {
    const errText = await plRes.text();
    throw new Error(`Spotify Web API từ chối quyền truy cập (mã lỗi ${plRes.status}).`);
  }

  const plData = await plRes.json();
  const name = plData.name || 'Playlist từ Spotify';
  const description = plData.description || '';
  const coverUrl = plData.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400';

  let allItems = [];
  let nextUrl = `https://api.spotify.com/v1/playlists/${playlistId}/tracks?limit=100&offset=0`;

  while (nextUrl) {
    const pageRes = await fetch(nextUrl, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!pageRes.ok) break;

    const pageData = await pageRes.json();
    if (pageData.items && pageData.items.length > 0) {
      allItems = allItems.concat(pageData.items);
    }
    nextUrl = pageData.next;
  }

  const tracks = allItems
    .filter(item => item && item.track && item.track.name)
    .map((item, idx) => {
      const t = item.track;
      const durSec = Math.round((t.duration_ms || 210000) / 1000);
      const artist = t.artists?.map(a => a.name).join(', ') || 'Unknown Artist';
      const thumb = t.album?.images?.[0]?.url || coverUrl;

      return {
        id: `sp-${t.id || idx}`,
        title: t.name,
        artist,
        duration: durSec,
        durationStr: formatDurationSec(durSec),
        thumbnail: thumb,
        isSpotify: true,
        query: `${t.name} ${artist}`
      };
    });

  return {
    id: `spotify-${playlistId}`,
    name,
    description: description ? description.replace(/<[^>]*>?/gm, '') : `Đồng bộ toàn bộ từ Spotify (${tracks.length} bài hát)`,
    coverUrl,
    total: tracks.length,
    tracks,
    isFullList: true
  };
}

async function fetchSpotifyPlaylistEmbed(targetUrl) {
  let type = 'playlist';
  let id = '';

  const match = targetUrl.match(/(playlist|album|track)[\/:]([a-zA-Z0-9]+)/);
  if (match) {
    type = match[1];
    id = match[2];
  } else {
    throw new Error('Link Spotify không hợp lệ. Vui lòng nhập link dạng https://open.spotify.com/playlist/...');
  }

  const embedUrl = `https://open.spotify.com/embed/${type}/${id}`;
  const res = await fetch(embedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    }
  });

  const html = await res.text();
  const startTag = '<script id="__NEXT_DATA__" type="application/json">';
  const start = html.indexOf(startTag);
  if (start === -1) {
    throw new Error('Không thể đọc dữ liệu playlist từ Spotify. Hãy đảm bảo playlist đang ở chế độ Công khai (Public).');
  }

  const end = html.indexOf('</script>', start);
  const jsonStr = html.substring(start + startTag.length, end);
  const data = JSON.parse(jsonStr);

  const entity = data.props?.pageProps?.state?.data?.entity;
  if (!entity) {
    throw new Error('Dữ liệu playlist không tồn tại hoặc ở chế độ riêng tư.');
  }

  const name = entity.name || entity.title || 'Playlist từ Spotify';
  const description = entity.description || '';
  const coverUrl = entity.images?.[0]?.url || entity.visualIdentity?.image?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400';

  const rawTracks = entity.trackList || [];
  const tracks = rawTracks.map((t, idx) => {
    const durSec = Math.round((t.duration || 210000) / 1000);
    return {
      id: `sp-${id}-${idx}`,
      title: t.title || 'Unknown Track',
      artist: t.subtitle || 'Unknown Artist',
      duration: durSec,
      durationStr: formatDurationSec(durSec),
      thumbnail: coverUrl,
      isSpotify: true,
      spotifyUri: t.uri || '',
      query: `${t.title || ''} ${t.subtitle || ''}`.trim()
    };
  });

  return {
    id: `spotify-${id}`,
    playlistId: id,
    name,
    description: description ? description.replace(/<[^>]*>?/gm, '') : `Nhập từ Spotify (${tracks.length} bài hát)`,
    coverUrl,
    total: tracks.length,
    tracks,
    isFullList: false,
    hasMoreThan100: tracks.length >= 100
  };
}

export default async function handler(req, res) {
  const protocol = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
  const url = new URL(req.url, `${protocol}://${host}`);
  const pathname = url.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  try {
    // 1. /api/search?q=...
    if (pathname.endsWith('/search')) {
      const query = url.searchParams.get('q');
      if (!query || query.trim().length === 0) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ results: [] }));
      }
      const videos = await searchYouTubeDirect(query.trim());
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ results: videos.slice(0, 24) }));
    }

    // 2. /api/trending
    if (pathname.endsWith('/trending')) {
      const videos = await searchYouTubeDirect('V-Pop acoustic chill trending');
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ results: videos.slice(0, 16) }));
    }

    // 3. /api/resolve?url=...
    if (pathname.endsWith('/resolve')) {
      const targetUrl = url.searchParams.get('url');
      if (!targetUrl) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'Thiếu tham số url' }));
      }
      let videoId = '';
      const match = targetUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
      if (match) videoId = match[1];
      else if (targetUrl.trim().length === 11) videoId = targetUrl.trim();

      if (!videoId) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: 'URL YouTube không hợp lệ' }));
      }

      const oRes = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
      const oData = await oRes.json();
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({
        id: videoId,
        title: oData.title || 'Bài hát YouTube',
        artist: oData.author_name || 'YouTube Music',
        duration: 210,
        durationStr: '3:30',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`
      }));
    }

    // 4. /api/spotify-import
    if (pathname.endsWith('/spotify-import')) {
      const targetUrl = url.searchParams.get('url');
      const clientId = url.searchParams.get('clientId');
      const clientSecret = url.searchParams.get('clientSecret');

      if (!targetUrl) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: 'Thiếu link Spotify' }));
      }

      let playlistData;
      if (clientId && clientSecret) {
        try {
          const match = targetUrl.match(/(playlist|album)[\/:]([a-zA-Z0-9]+)/);
          const playlistId = match ? match[2] : targetUrl.trim();
          playlistData = await fetchAllSpotifyTracksWithApi(playlistId, clientId, clientSecret);
        } catch (apiErr) {
          playlistData = await fetchSpotifyPlaylistEmbed(targetUrl.trim());
          playlistData.usedFallback = true;
          playlistData.apiErrorNote = apiErr.message;
        }
      } else {
        playlistData = await fetchSpotifyPlaylistEmbed(targetUrl.trim());
      }

      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(playlistData));
    }

    // 5. /api/match-youtube
    if (pathname.endsWith('/match-youtube')) {
      const query = url.searchParams.get('q');
      if (!query) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: 'Thiếu tham số query' }));
      }
      const videos = await searchYouTubeDirect(`${query} official audio`);
      const bestMatch = videos[0] || (await searchYouTubeDirect(query))[0];
      res.setHeader('Content-Type', 'application/json');
      if (bestMatch) {
        return res.end(JSON.stringify(bestMatch));
      } else {
        res.statusCode = 404;
        return res.end(JSON.stringify({ error: 'Không tìm thấy video phù hợp' }));
      }
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Endpoint không tồn tại' }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err.message }));
  }
}
