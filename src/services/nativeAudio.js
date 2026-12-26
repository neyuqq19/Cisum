// Native iOS helper for Capacitor:
// 1. Resolves relative /api/* paths to the deployed Vercel backend inside capacitor://localhost
// 2. Extracts direct YouTube audio/mp4 (itag 140) URLs via CapacitorHttp (native Swift URLSession)
//    using the iPhone's own Wi-Fi/4G IP — bypassing Vercel datacenter bot checks and CORS.

import { Capacitor, CapacitorHttp } from '@capacitor/core';

const API_BASE_URL = 'https://cisum-music.vercel.app';
const CACHE_TTL = 30 * 60 * 1000;
const audioUrlCache = new Map();
let cachedVisitorData = null;

const INNERTUBE_CLIENTS = [
  {
    name: 'IOS',
    clientId: '5',
    version: '20.11.6',
    userAgent: 'com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)',
    contextClient: {
      clientName: 'IOS',
      clientVersion: '20.11.6',
      deviceModel: 'iPhone10,4',
      osName: 'iOS',
      osVersion: '16.7.7.20H330',
      hl: 'vi',
      gl: 'VN'
    }
  },
  {
    name: 'ANDROID_VR',
    clientId: '28',
    version: '1.65.10',
    userAgent: 'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    contextClient: {
      clientName: 'ANDROID_VR',
      clientVersion: '1.65.10',
      androidSdkVersion: 32,
      deviceMake: 'Oculus',
      deviceModel: 'Quest 3',
      hl: 'vi',
      gl: 'VN'
    }
  }
];

export function isNativePlatform() {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

export function isNativeIOS() {
  return isNativePlatform() && Capacitor.getPlatform() === 'ios';
}

export function apiUrl(path) {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  if (isNativePlatform()) {
    return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
  }
  return path;
}

export function clearCachedAudioUrl(videoId) {
  if (videoId) {
    audioUrlCache.delete(videoId);
  }
}

async function fetchVisitorData() {
  if (cachedVisitorData) return cachedVisitorData;
  try {
    const res = await CapacitorHttp.request({
      method: 'POST',
      url: 'https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': INNERTUBE_CLIENTS[0].userAgent
      },
      data: {
        context: {
          client: INNERTUBE_CLIENTS[0].contextClient
        }
      }
    });
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    const vd = data?.responseContext?.visitorData;
    if (vd) {
      cachedVisitorData = vd;
      return vd;
    }
  } catch (err) {
    console.warn('Could not fetch YouTube visitorData:', err?.message || err);
  }
  return null;
}

function pickBestAudioUrl(streamingData) {
  const adaptive = streamingData?.adaptiveFormats || [];
  const audioFormats = adaptive.filter(
    (f) => f && f.mimeType?.startsWith('audio/') && f.url
  );
  if (audioFormats.length === 0) return null;

  const preferred =
    audioFormats.find((f) => f.itag === 140) ||
    audioFormats.find((f) => f.mimeType?.includes('audio/mp4')) ||
    audioFormats[0];

  return preferred?.url || null;
}

export async function extractNativeAudioUrl(videoId, { forceRefresh = false } = {}) {
  if (!isNativeIOS() || !videoId) return null;

  if (!forceRefresh) {
    const cached = audioUrlCache.get(videoId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      return cached.url;
    }
  } else {
    audioUrlCache.delete(videoId);
  }

  const visitorData = await fetchVisitorData();
  const errors = [];

  for (const client of INNERTUBE_CLIENTS) {
    try {
      const headers = {
        'Content-Type': 'application/json',
        'User-Agent': client.userAgent,
        'X-YouTube-Client-Name': client.clientId,
        'X-YouTube-Client-Version': client.version
      };
      if (visitorData) {
        headers['X-Goog-Visitor-Id'] = visitorData;
      }

      const clientPayload = { ...client.contextClient, userAgent: client.userAgent };
      if (visitorData) {
        clientPayload.visitorData = visitorData;
      }

      const res = await CapacitorHttp.request({
        method: 'POST',
        url: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        headers,
        data: {
          videoId,
          context: { client: clientPayload },
          contentCheckOk: true,
          racyCheckOk: true
        }
      });

      const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      const directUrl = pickBestAudioUrl(data?.streamingData);
      if (directUrl) {
        audioUrlCache.set(videoId, { url: directUrl, timestamp: Date.now() });
        return directUrl;
      }

      const status = data?.playabilityStatus?.status || 'UNKNOWN';
      const reason = data?.playabilityStatus?.reason || '';
      errors.push(`${client.name}: ${status}${reason ? ` (${reason})` : ''}`);
    } catch (err) {
      errors.push(`${client.name}: ${err?.message || err}`);
    }
  }

  console.warn('Native YouTube extraction failed:', errors.join('; '));
  return null;
}
