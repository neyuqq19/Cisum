// Native iOS helper for Capacitor:
// 1. Resolves relative /api/* paths to the deployed Vercel backend inside capacitor://localhost
// 2. Extracts direct YouTube audio streams via CapacitorHttp (native Swift URLSession)
//    using the iPhone's own Wi-Fi/4G IP — bypassing Vercel datacenter bot checks and CORS.
//
// Uses VISIONOS as the primary client because it returns audio/mp4 (itag 140) URLs that
// accept AppleCoreMedia requests BOTH with and without a Range header (200/206), plus
// native Apple HLS (hlsManifestUrl) as a reliable fallback for iOS AVPlayer.

import { Capacitor, CapacitorHttp } from '@capacitor/core';

const API_BASE_URL = 'https://cisum-music.vercel.app';
const CACHE_TTL = 30 * 60 * 1000;
const audioUrlCache = new Map();
let cachedVisitorData = null;

const INNERTUBE_CLIENTS = [
  {
    name: 'VISIONOS',
    clientId: '101',
    version: '1.02',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    contextClient: {
      clientName: 'VISIONOS',
      clientVersion: '1.02',
      deviceMake: 'Apple',
      deviceModel: 'RealityDevice17,1',
      osName: 'visionOS',
      osVersion: '26.5.23O471',
      hl: 'vi',
      gl: 'VN'
    }
  },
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
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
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

async function fetchVisitorData(forceRefresh = false) {
  if (cachedVisitorData && !forceRefresh) return cachedVisitorData;
  const primary = INNERTUBE_CLIENTS[0];
  try {
    const res = await CapacitorHttp.request({
      method: 'POST',
      url: 'https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': primary.userAgent
      },
      data: {
        context: {
          client: primary.contextClient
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

function collectAudioCandidates(streamingData) {
  const candidates = [];
  const adaptive = streamingData?.adaptiveFormats || [];
  const progressive = streamingData?.formats || [];
  const audioFormats = adaptive.filter((f) => f && f.mimeType?.startsWith('audio/') && f.url);

  // 1. Prefer itag 140 (AAC / audio/mp4)
  const a140 = audioFormats.find((f) => f.itag === 140);
  if (a140?.url) candidates.push(a140.url);

  // 2. Other audio/mp4 formats
  const otherMp4 = audioFormats.find(
    (f) => f.itag !== 140 && f.mimeType?.includes('audio/mp4')
  );
  if (otherMp4?.url) candidates.push(otherMp4.url);

  // 3. Native Apple HLS manifest (excellent iOS AVPlayer compatibility)
  if (streamingData?.hlsManifestUrl) {
    candidates.push(streamingData.hlsManifestUrl);
  }

  // 4. Progressive mp4 fallback (itag 18) if available
  const prog18 = progressive.find((f) => f && f.itag === 18 && f.url);
  if (prog18?.url) candidates.push(prog18.url);

  // 5. Any remaining audio stream
  const firstAudio = audioFormats[0];
  if (firstAudio?.url && !candidates.includes(firstAudio.url)) {
    candidates.push(firstAudio.url);
  }

  return candidates;
}

export async function extractNativeAudioCandidates(videoId, { forceRefresh = false } = {}) {
  if (!isNativeIOS() || !videoId) return [];

  if (!forceRefresh) {
    const cached = audioUrlCache.get(videoId);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL && cached.urls?.length) {
      return cached.urls;
    }
  } else {
    audioUrlCache.delete(videoId);
  }

  const visitorData = await fetchVisitorData(forceRefresh);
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
      const urls = collectAudioCandidates(data?.streamingData);
      if (urls.length > 0) {
        audioUrlCache.set(videoId, { urls, timestamp: Date.now() });
        return urls;
      }

      const status = data?.playabilityStatus?.status || 'UNKNOWN';
      const reason = data?.playabilityStatus?.reason || '';
      errors.push(`${client.name}: ${status}${reason ? ` (${reason})` : ''}`);
    } catch (err) {
      errors.push(`${client.name}: ${err?.message || err}`);
    }
  }

  console.warn('Native YouTube extraction failed:', errors.join('; '));
  return [];
}

export async function extractNativeAudioUrl(videoId, opts) {
  const urls = await extractNativeAudioCandidates(videoId, opts);
  return urls[0] || null;
}
