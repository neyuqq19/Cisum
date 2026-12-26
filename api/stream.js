// Vercel Serverless Function: Audio Stream Proxy for iOS & Desktop Background Playback
// Uses pure-JS youtubei.js (Innertube) to extract audio-only stream URL from YouTube
// and proxies it with HTTP Range support. No external yt-dlp binary required on Vercel.

import { execFileSync } from 'child_process';
import { Readable } from 'stream';
import { Innertube } from 'youtubei.js';

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const INNERTUBE_CLIENTS = ['IOS', 'ANDROID_VR', 'VISIONOS'];

// Cache extracted audio URLs for 30 minutes (upstream URLs expire after ~6 hours)
const urlCache = new Map();
const CACHE_TTL = 30 * 60 * 1000;

let innertubePromise = null;

function getInnertube() {
  if (!innertubePromise) {
    const opts = { retrieve_player: false };
    if (process.env.YOUTUBE_COOKIE) {
      opts.cookie = process.env.YOUTUBE_COOKIE;
    }
    innertubePromise = Innertube.create(opts).catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}

function getCachedEntry(videoId) {
  const cached = urlCache.get(videoId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached;
  }
  urlCache.delete(videoId);
  return null;
}

function pickBestAudioFormat(formats) {
  const audioFormats = formats.filter((f) => f && f.has_audio && !f.has_video);
  if (audioFormats.length === 0) return null;

  // Prefer itag 140 (AAC / audio/mp4) for broad iOS Safari & desktop support
  return (
    audioFormats.find((f) => f.itag === 140) ||
    audioFormats.find((f) => f.mime_type?.includes('audio/mp4')) ||
    audioFormats[0]
  );
}

async function extractWithInnertube(videoId) {
  const yt = await getInnertube();
  const errors = [];

  for (const client of INNERTUBE_CLIENTS) {
    try {
      const info = await yt.getBasicInfo(videoId, { client });
      const formats = info.streaming_data?.adaptive_formats || [];
      const best = pickBestAudioFormat(formats);
      if (!best) {
        const status = info.playability_status?.status;
        const reason = info.playability_status?.reason;
        errors.push(`${client}: ${status || 'no audio formats'}${reason ? ` (${reason})` : ''}`);
        continue;
      }

      let audioUrl = best.url;
      if (!audioUrl && yt.session?.player) {
        audioUrl = await best.decipher(yt.session.player);
      }

      if (audioUrl && audioUrl.startsWith('http')) {
        const mimeType = best.mime_type?.split(';')[0]?.trim() || 'audio/mp4';
        return { url: audioUrl, mimeType };
      }

      errors.push(`${client}: empty stream URL`);
    } catch (err) {
      errors.push(`${client}: ${err.message}`);
    }
  }

  throw new Error(`youtubei.js failed (${errors.join('; ')})`);
}

function extractWithYtDlpLocal(videoId) {
  const url = execFileSync(
    'yt-dlp',
    ['-f', 'ba[ext=m4a]/140/ba', '--get-url', `https://www.youtube.com/watch?v=${videoId}`],
    { encoding: 'utf-8', timeout: 15000 }
  ).trim();

  if (url && url.startsWith('http')) {
    return { url, mimeType: 'audio/mp4' };
  }
  throw new Error('yt-dlp returned invalid URL');
}

async function extractAudioEntry(videoId, { forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = getCachedEntry(videoId);
    if (cached) return cached;
  } else {
    urlCache.delete(videoId);
  }

  try {
    const entry = await extractWithInnertube(videoId);
    const saved = { ...entry, timestamp: Date.now() };
    urlCache.set(videoId, saved);
    return saved;
  } catch (innertubeErr) {
    // Only attempt local yt-dlp binary outside Vercel Serverless
    if (!process.env.VERCEL) {
      try {
        const entry = extractWithYtDlpLocal(videoId);
        const saved = { ...entry, timestamp: Date.now() };
        urlCache.set(videoId, saved);
        return saved;
      } catch (ytDlpErr) {
        throw new Error(
          `Failed to extract audio: ${innertubeErr.message}; yt-dlp fallback: ${ytDlpErr.message}`
        );
      }
    }
    throw new Error(`Failed to extract audio: ${innertubeErr.message}`);
  }
}

async function fetchUpstreamAudio(audioUrl, rangeHeader) {
  const fetchHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };
  if (rangeHeader) {
    fetchHeaders['Range'] = rangeHeader;
  }
  return fetch(audioUrl, { headers: fetchHeaders });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const videoId = parsedUrl.searchParams.get('id')?.trim() || '';

  if (!VIDEO_ID_RE.test(videoId)) {
    return sendJson(res, 400, { error: 'Missing or invalid YouTube video ID' });
  }

  try {
    let entry = await extractAudioEntry(videoId);
    let audioRes = await fetchUpstreamAudio(entry.url, req.headers.range);

    // Retry once with a fresh stream URL if cached URL expired or was rejected
    if (audioRes.status === 403 || audioRes.status === 410) {
      await audioRes.body?.cancel?.().catch(() => {});
      entry = await extractAudioEntry(videoId, { forceRefresh: true });
      audioRes = await fetchUpstreamAudio(entry.url, req.headers.range);
    }

    if (audioRes.status !== 200 && audioRes.status !== 206) {
      await audioRes.body?.cancel?.().catch(() => {});
      return sendJson(res, 502, {
        error: `Upstream audio server returned HTTP ${audioRes.status}`
      });
    }

    res.statusCode = audioRes.status;
    res.setHeader('Content-Type', audioRes.headers.get('content-type') || entry.mimeType || 'audio/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const contentLength = audioRes.headers.get('content-length');
    const contentRange = audioRes.headers.get('content-range');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.method === 'HEAD' || !audioRes.body) {
      await audioRes.body?.cancel?.().catch(() => {});
      return res.end();
    }

    const nodeStream = Readable.fromWeb(audioRes.body);
    const cleanup = () => {
      if (!nodeStream.destroyed) {
        nodeStream.destroy();
      }
    };

    req.on('close', cleanup);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        sendJson(res, 502, { error: 'Upstream audio stream interrupted' });
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    console.warn('Audio stream unavailable:', err.message);
    if (!res.headersSent) {
      res.setHeader('Cache-Control', 'no-store');
      sendJson(res, 503, {
        error: err.message,
        code: 'STREAM_UNAVAILABLE',
        fallback: 'youtube-iframe'
      });
    } else {
      res.end();
    }
  }
}
