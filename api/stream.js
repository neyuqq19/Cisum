// Vercel Serverless Function: Audio Stream Proxy for iOS Background Playback
// Uses yt-dlp to extract audio-only stream URL from YouTube and proxies it to the client
// This enables <audio> element playback which supports iOS background audio

import { execSync } from 'child_process';

// Cache audio URLs for 30 minutes (they expire after ~6 hours)
const urlCache = new Map();
const CACHE_TTL = 30 * 60 * 1000;

function getCachedUrl(videoId) {
  const cached = urlCache.get(videoId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.url;
  }
  urlCache.delete(videoId);
  return null;
}

function getAudioUrl(videoId) {
  const cached = getCachedUrl(videoId);
  if (cached) return cached;

  try {
    // yt-dlp: get best audio-only URL (prefer AAC/m4a format 140 for iOS Safari & Android support)
    const url = execSync(
      `yt-dlp -f "ba[ext=m4a]/140/ba" --get-url "https://www.youtube.com/watch?v=${videoId}"`,
      { encoding: 'utf-8', timeout: 15000 }
    ).trim();

    if (url && url.startsWith('http')) {
      urlCache.set(videoId, { url, timestamp: Date.now() });
      return url;
    }
    throw new Error('yt-dlp returned invalid URL');
  } catch (err) {
    throw new Error(`Failed to extract audio: ${err.message}`);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const videoId = url.searchParams.get('id');

  if (!videoId) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Missing video ID parameter' }));
  }

  try {
    const audioUrl = getAudioUrl(videoId);

    // Proxy the audio stream with Range support (important for iOS seeking)
    const fetchHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    };

    if (req.headers.range) {
      fetchHeaders['Range'] = req.headers.range;
    }

    const audioRes = await fetch(audioUrl, { headers: fetchHeaders });

    // Forward essential headers
    res.statusCode = audioRes.status;
    
    const contentType = audioRes.headers.get('content-type') || 'audio/mp4';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const contentLength = audioRes.headers.get('content-length');
    const contentRange = audioRes.headers.get('content-range');
    
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    // Pipe the audio data
    const reader = audioRes.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
    } catch (streamErr) {
      // Client disconnected, that's OK
    }
    res.end();
  } catch (err) {
    console.error('Audio stream error:', err.message);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err.message }));
    }
  }
}
