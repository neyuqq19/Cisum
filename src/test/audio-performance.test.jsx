import React, { Profiler } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';

const { listeners, mockNative, mockCapacitorHttp } = vi.hoisted(() => {
  const listeners = new Map();
  const mockNative = {
    playAudio: vi.fn(async () => ({ ok: true, duration: 200 })),
    pause: vi.fn(async () => ({ ok: true })),
    resume: vi.fn(async () => ({ ok: true })),
    seek: vi.fn(async () => ({ ok: true })),
    setVolume: vi.fn(async () => ({ ok: true })),
    stop: vi.fn(async () => ({ ok: true })),
    startWebAuth: vi.fn(async () => ({ url: '' })),
    addListener: vi.fn(async (eventName, cb) => {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(cb);
      return {
        remove: () => listeners.get(eventName)?.delete(cb)
      };
    }),
    emit(eventName, data) {
      listeners.get(eventName)?.forEach((cb) => cb(data));
    },
    reset() {
      listeners.clear();
      this.playAudio.mockClear().mockResolvedValue({ ok: true, duration: 200 });
      this.pause.mockClear().mockResolvedValue({ ok: true });
      this.resume.mockClear().mockResolvedValue({ ok: true });
      this.seek.mockClear().mockResolvedValue({ ok: true });
      this.setVolume.mockClear().mockResolvedValue({ ok: true });
      this.stop.mockClear().mockResolvedValue({ ok: true });
      this.addListener.mockClear();
    }
  };

  const mockCapacitorHttp = {
    request: vi.fn()
  };

  return { listeners, mockNative, mockCapacitorHttp };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => 'ios'
  },
  CapacitorHttp: mockCapacitorHttp,
  registerPlugin: (name) => {
    if (name === 'CisumNative') return mockNative;
    return {};
  }
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({ remove: () => {} }))
  }
}));

vi.mock('../services/firebase', () => ({
  initFirebase: () => null,
  subscribeAuthState: (cb) => {
    cb(null);
    return () => {};
  },
  loginWithGoogle: vi.fn(),
  completeNativeGoogleAuth: vi.fn(),
  loginAnonymously: vi.fn(),
  logoutUser: vi.fn(),
  isFirebaseConfigured: () => false,
  getFirebaseConfig: () => null,
  saveFirebaseConfig: vi.fn(),
  clearFirebaseConfig: vi.fn(),
  subscribeUserPlaylists: () => () => {},
  subscribeUserTracks: () => () => {},
  syncPlaylistToFirestore: vi.fn(async () => {}),
  deletePlaylistFromFirestore: vi.fn(async () => {}),
  syncTrackToFirestore: vi.fn(async () => {}),
  uploadAllLocalToFirestore: vi.fn(async () => {})
}));

import { AuthProvider } from '../context/AuthContext';
import { LibraryProvider } from '../context/LibraryContext';
import { AudioProvider, useAudio } from '../context/AudioContext';
import { clearCachedAudioUrl } from '../services/nativeAudio';
import TrackItem from '../components/TrackItem';
import MiniPlayer from '../components/MiniPlayer';
import PlayerBar from '../components/PlayerBar';
import FullscreenPlayer from '../components/FullscreenPlayer';

function ControlRefProbe({ onCapture }) {
  const { togglePlay, seek, playNext, playPrevious, toggleRepeat, toggleShuffle } = useAudio();
  React.useEffect(() => {
    onCapture({ togglePlay, seek, playNext, playPrevious, toggleRepeat, toggleShuffle });
  });
  return null;
}

const SAMPLE_TRACKS = [
  {
    id: 'vidTrack001',
    title: 'Bài Hát Một',
    artist: 'Nghệ Sĩ A',
    duration: 200,
    durationStr: '3:20',
    thumbnail: 'https://i.ytimg.com/vi/vidTrack001/hq720.jpg'
  },
  {
    id: 'vidTrack002',
    title: 'Bài Hát Hai',
    artist: 'Nghệ Sĩ B',
    duration: 180,
    durationStr: '3:00',
    thumbnail: 'https://i.ytimg.com/vi/vidTrack002/hqdefault.jpg'
  }
];

function mockYoutubeExtractionSuccess() {
  mockCapacitorHttp.request.mockImplementation(async ({ url }) => {
    if (url.includes('/visitor_id')) {
      return { data: { responseContext: { visitorData: 'visitor-test-token' } } };
    }
    if (url.includes('/player')) {
      return {
        data: {
          streamingData: {
            adaptiveFormats: [
              {
                itag: 140,
                mimeType: 'audio/mp4; codecs="mp4a.40.2"',
                url: 'https://example.com/audio-stream.m4a'
              }
            ]
          }
        }
      };
    }
    return { data: '' };
  });
}

function mockYoutubeExtractionFailure() {
  mockCapacitorHttp.request.mockImplementation(async ({ url }) => {
    if (url.includes('/visitor_id')) {
      return { data: { responseContext: { visitorData: 'visitor-fail-token' } } };
    }
    return {
      data: {
        playabilityStatus: { status: 'UNPLAYABLE', reason: 'Blocked in test' }
      }
    };
  });
}

function renderPlayerTree(onTrackRender, onCaptureControls = () => {}) {
  return render(
    <AuthProvider>
      <LibraryProvider>
        <AudioProvider>
          <ControlRefProbe onCapture={onCaptureControls} />
          <Profiler id="track-item-0" onRender={onTrackRender}>
            <TrackItem track={SAMPLE_TRACKS[0]} index={0} trackList={SAMPLE_TRACKS} />
          </Profiler>
          <TrackItem track={SAMPLE_TRACKS[1]} index={1} trackList={SAMPLE_TRACKS} />
          <PlayerBar />
          <MiniPlayer />
          <FullscreenPlayer />
        </AudioProvider>
      </LibraryProvider>
    </AuthProvider>
  );
}

describe('Audio playback performance & native iOS behavior', () => {
  beforeEach(() => {
    mockNative.reset();
    mockCapacitorHttp.request.mockReset();
    clearCachedAudioUrl('vidTrack001');
    clearCachedAudioUrl('vidTrack002');
    mockYoutubeExtractionSuccess();
    document.querySelectorAll('script[src*="youtube.com/iframe_api"]').forEach((el) => el.remove());
    delete window.YT;
    delete window.onYouTubeIframeAPIReady;
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      writable: true,
      value: {
        metadata: null,
        playbackState: 'none',
        setActionHandler: vi.fn(),
        setPositionState: vi.fn()
      }
    });
    global.MediaMetadata = class MediaMetadata {
      constructor(init) {
        Object.assign(this, init);
      }
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updates MiniPlayer, PlayerBar, and FullscreenPlayer progress without re-rendering TrackItem or breaking control ref stability on timeupdate ticks', async () => {
    let trackRenderCount = 0;
    const controlRefs = [];
    const { container } = renderPlayerTree(
      () => { trackRenderCount += 1; },
      (refs) => { controlRefs.push(refs); }
    );

    // Click first track to start playback
    fireEvent.click(screen.getByText('Bài Hát Một'));

    await waitFor(() => {
      expect(mockNative.playAudio).toHaveBeenCalledTimes(1);
    });

    // Open FullscreenPlayer via MiniPlayer
    const miniPlayer = container.querySelector('.apple-mini-player');
    expect(miniPlayer).toBeTruthy();
    fireEvent.click(miniPlayer);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Đang phát' })).toBeTruthy();
    });

    const rendersBeforeTicks = trackRenderCount;
    const refsBeforeTicks = controlRefs[controlRefs.length - 1];

    // Emit 5 consecutive timeupdate ticks from native AVPlayer
    for (let sec = 10; sec <= 14; sec += 1) {
      act(() => {
        mockNative.emit('timeupdate', {
          currentTime: sec,
          duration: 200,
          isPlaying: true
        });
      });
    }

    // Fullscreen scrubber, Desktop PlayerBar, and MiniPlayer progress bar reflect the latest progress
    const fs = within(screen.getByRole('dialog', { name: 'Đang phát' }));
    expect(fs.getByText('0:14')).toBeTruthy();
    const dock = within(container.querySelector('.apple-floating-dock-wrapper'));
    expect(dock.getByText('0:14')).toBeTruthy();
    const progressBar = container.querySelector('.mini-apple-progress-bar');
    expect(progressBar.style.transform).toBe('scaleX(0.07)');

    // TrackItem MUST NOT re-render and control callback references MUST stay stable
    expect(trackRenderCount).toBe(rendersBeforeTicks);
    const refsAfterTicks = controlRefs[controlRefs.length - 1];
    expect(refsAfterTicks.togglePlay).toBe(refsBeforeTicks.togglePlay);
    expect(refsAfterTicks.seek).toBe(refsBeforeTicks.seek);
    expect(refsAfterTicks.playNext).toBe(refsBeforeTicks.playNext);
    expect(refsAfterTicks.playPrevious).toBe(refsBeforeTicks.playPrevious);
    expect(refsAfterTicks.toggleRepeat).toBe(refsBeforeTicks.toggleRepeat);
    expect(refsAfterTicks.toggleShuffle).toBe(refsBeforeTicks.toggleShuffle);
  });

  it('keeps playback controls working (togglePlay, seek, next, prev, shuffle, repeat)', async () => {
    const { container } = renderPlayerTree(() => {});

    fireEvent.click(screen.getByText('Bài Hát Một'));
    await waitFor(() => {
      expect(mockNative.playAudio).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(container.querySelector('.apple-mini-player'));
    const dialog = await screen.findByRole('dialog', { name: 'Đang phát' });
    const fs = within(dialog);

    // Pause then resume
    fireEvent.click(fs.getByRole('button', { name: 'Tạm dừng' }));
    expect(mockNative.pause).toHaveBeenCalledTimes(1);

    fireEvent.click(fs.getByRole('button', { name: 'Phát' }));
    expect(mockNative.resume).toHaveBeenCalledTimes(1);

    // Seek via range slider
    const slider = fs.getByRole('slider', { name: 'Vị trí phát' });
    fireEvent.change(slider, { target: { value: '45' } });
    expect(mockNative.seek).toHaveBeenCalledWith({ time: 45 });
    expect(fs.getByText('0:45')).toBeTruthy();

    // Toggle repeat modes: off -> all -> one -> off
    fireEvent.click(fs.getByRole('button', { name: 'Không lặp lại' }));
    expect(fs.getByRole('button', { name: 'Lặp lại tất cả' })).toBeTruthy();
    fireEvent.click(fs.getByRole('button', { name: 'Lặp lại tất cả' }));
    expect(fs.getByRole('button', { name: 'Lặp lại một bài' })).toBeTruthy();

    // Toggle shuffle
    const shuffleBtn = fs.getByRole('button', { name: 'Phát ngẫu nhiên' });
    fireEvent.click(shuffleBtn);
    expect(shuffleBtn.getAttribute('aria-pressed')).toBe('true');

    // Next track
    fireEvent.click(fs.getByRole('button', { name: 'Bài tiếp theo' }));
    await waitFor(() => {
      expect(mockNative.playAudio).toHaveBeenCalledTimes(2);
    });

    // Previous track (at 0s returns to previous track in shuffle history)
    fireEvent.click(fs.getByRole('button', { name: 'Bài trước' }));
    await waitFor(() => {
      expect(mockNative.playAudio).toHaveBeenCalledTimes(3);
    });
  });

  it('does not load YouTube IFrame API, mount hidden player, or overwrite Web Media Session on native iOS playback success', async () => {
    const { container } = renderPlayerTree(() => {});

    fireEvent.click(screen.getByText('Bài Hát Một'));
    await waitFor(() => {
      expect(mockNative.playAudio).toHaveBeenCalledTimes(1);
    });

    expect(document.querySelector('script[src*="youtube.com/iframe_api"]')).toBeNull();
    expect(container.querySelector('#yt-player-wrapper')).toBeNull();
    expect(navigator.mediaSession.metadata).toBeNull();
  });

  it('lazily mounts YouTube IFrame fallback only when all native iOS audio candidates fail', async () => {
    mockYoutubeExtractionFailure();
    const { container } = renderPlayerTree(() => {});

    // Initially absent on native iOS
    expect(document.querySelector('script[src*="youtube.com/iframe_api"]')).toBeNull();
    expect(container.querySelector('#yt-player-wrapper')).toBeNull();

    fireEvent.click(screen.getByText('Bài Hát Một'));

    await waitFor(() => {
      expect(document.querySelector('script[src*="youtube.com/iframe_api"]')).toBeTruthy();
      expect(container.querySelector('#yt-player-wrapper')).toBeTruthy();
    });
  });
});
