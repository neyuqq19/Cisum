import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';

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

// Tìm kiếm trực tiếp qua YouTube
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

// 1. Lấy toàn bộ bài hát Spotify qua Official API với Pagination (khi có Client ID & Secret)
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

  // Lấy thông tin chi tiết playlist
  const plRes = await fetch(`https://api.spotify.com/v1/playlists/${playlistId}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!plRes.ok) {
    const errText = await plRes.text();
    console.warn(`Spotify API playlist fetch failed with status ${plRes.status}:`, errText);
    throw new Error(`Spotify Web API từ chối quyền truy cập (mã lỗi ${plRes.status}).`);
  }

  const plData = await plRes.json();
  const name = plData.name || 'Playlist từ Spotify';
  const description = plData.description || '';
  const coverUrl = plData.images?.[0]?.url || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400';

  // Lặp phân trang (Pagination) để lấy TOÀN BỘ bài hát (kể cả 200, 500, 1000 bài!)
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

// 2. Lấy 100 bài đầu qua Embed (chế độ không cần API key)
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
    isFullList: false, // Embed chỉ trả về tối đa 100 bài
    hasMoreThan100: tracks.length >= 100
  };
}

// Plugin cung cấp API cho Cisum
function musicApiPlugin() {
  return {
    name: 'music-api-plugin',
    configureServer(server) {
      // === Audio Stream Proxy cho iOS Background Play ===
      const streamUrlCache = new Map();
      const STREAM_CACHE_TTL = 30 * 60 * 1000;

      server.middlewares.use('/api/stream', async (req, res) => {
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const videoId = url.searchParams.get('id');

          if (!videoId) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Missing video ID' }));
          }

          // Check cache
          let audioUrl;
          const cached = streamUrlCache.get(videoId);
          if (cached && Date.now() - cached.timestamp < STREAM_CACHE_TTL) {
            audioUrl = cached.url;
          } else {
            // Extract audio URL via yt-dlp (prefer AAC/m4a format 140 for iOS Safari & Android support)
            audioUrl = execSync(
              `yt-dlp -f "ba[ext=m4a]/140/ba" --get-url "https://www.youtube.com/watch?v=${videoId}"`,
              { encoding: 'utf-8', timeout: 15000 }
            ).trim();

            if (!audioUrl || !audioUrl.startsWith('http')) {
              throw new Error('yt-dlp returned invalid URL');
            }
            streamUrlCache.set(videoId, { url: audioUrl, timestamp: Date.now() });
          }

          // Proxy audio stream with Range support
          const fetchHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          };
          if (req.headers.range) {
            fetchHeaders['Range'] = req.headers.range;
          }

          const audioRes = await fetch(audioUrl, { headers: fetchHeaders });

          res.statusCode = audioRes.status;
          res.setHeader('Content-Type', audioRes.headers.get('content-type') || 'audio/mp4');
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
          res.setHeader('Cache-Control', 'public, max-age=3600');

          const cl = audioRes.headers.get('content-length');
          const cr = audioRes.headers.get('content-range');
          if (cl) res.setHeader('Content-Length', cl);
          if (cr) res.setHeader('Content-Range', cr);

          // Pipe stream
          const reader = audioRes.body.getReader();
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              res.write(Buffer.from(value));
            }
          } catch (e) { /* client disconnected */ }
          res.end();
        } catch (err) {
          console.error('Audio stream error:', err.message);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
          }
        }
      });

      // 1. Endpoint tìm kiếm bài hát trên YouTube: /api/search?q=...
      server.middlewares.use('/api/search', async (req, res) => {
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const query = url.searchParams.get('q');
          
          if (!query || query.trim().length === 0) {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ results: [] }));
          }

          const videos = await searchYouTubeDirect(query.trim());

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify({ results: videos.slice(0, 24) }));
        } catch (err) {
          console.error('Lỗi tìm kiếm YouTube:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message, results: [] }));
        }
      });

      // 2. Endpoint trích xuất link YouTube trực tiếp: /api/resolve?url=...
      server.middlewares.use('/api/resolve', async (req, res) => {
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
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
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify({
            id: videoId,
            title: oData.title || 'Bài hát YouTube',
            artist: oData.author_name || 'YouTube Music',
            duration: 210,
            durationStr: '3:30',
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${videoId}`
          }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message }));
        }
      });

      // 3. Endpoint khám phá nhạc thịnh hành: /api/trending
      server.middlewares.use('/api/trending', async (req, res) => {
        try {
          const videos = await searchYouTubeDirect('V-Pop acoustic chill trending');
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify({ results: videos.slice(0, 16) }));
        } catch (err) {
          console.error('Lỗi lấy trending:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message, results: [] }));
        }
      });

      // 4. Endpoint Fetch Playlist từ Spotify (hỗ trợ cả Embed và Official API với Pagination):
      server.middlewares.use('/api/spotify-import', async (req, res) => {
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const targetUrl = url.searchParams.get('url');
          const clientId = url.searchParams.get('clientId');
          const clientSecret = url.searchParams.get('clientSecret');

          if (!targetUrl) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Thiếu link Spotify' }));
          }

          let playlistData;

          // Nếu có Client ID & Client Secret, thử gọi official API để lấy TOÀN BỘ (> 100 bài)
          if (clientId && clientSecret) {
            try {
              const match = targetUrl.match(/(playlist|album)[\/:]([a-zA-Z0-9]+)/);
              const playlistId = match ? match[2] : targetUrl.trim();
              playlistData = await fetchAllSpotifyTracksWithApi(playlistId, clientId, clientSecret);
            } catch (apiErr) {
              console.warn('[Spotify API Warning]', apiErr.message, '-> Tự động chuyển về nạp 100 bài qua Embed');
              playlistData = await fetchSpotifyPlaylistEmbed(targetUrl.trim());
              playlistData.usedFallback = true;
              playlistData.apiErrorNote = apiErr.message;
            }
          } else {
            // Mặc định đọc qua Embed (lấy 100 bài đầu miễn phí không cần cấu hình)
            playlistData = await fetchSpotifyPlaylistEmbed(targetUrl.trim());
          }

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(JSON.stringify(playlistData));
        } catch (err) {
          console.error('Lỗi import Spotify:', err.message);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message }));
        }
      });

      // 5. Endpoint match YouTube:
      server.middlewares.use('/api/match-youtube', async (req, res) => {
        try {
          const url = new URL(req.url, `http://${req.headers.host}`);
          const query = url.searchParams.get('q');

          if (!query) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Thiếu tham số tìm kiếm' }));
          }

          const videos = await searchYouTubeDirect(`${query} official audio`);
          const bestMatch = videos[0] || (await searchYouTubeDirect(query))[0];

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          if (bestMatch) {
            res.end(JSON.stringify(bestMatch));
          } else {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Không tìm thấy video phù hợp' }));
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), musicApiPlugin()],
  server: {
    host: true,
    port: 5173
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js'
  }
});
