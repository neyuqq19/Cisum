import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { getCompactThumbnail } from '../utils/thumbnails';

const { mockNative } = vi.hoisted(() => ({
  mockNative: {
    playAudio: vi.fn(async () => ({ ok: true, duration: 200 })),
    pause: vi.fn(async () => ({ ok: true })),
    resume: vi.fn(async () => ({ ok: true })),
    seek: vi.fn(async () => ({ ok: true })),
    setVolume: vi.fn(async () => ({ ok: true })),
    stop: vi.fn(async () => ({ ok: true })),
    startWebAuth: vi.fn(async () => ({ url: '' })),
    addListener: vi.fn(async () => ({ remove: () => {} }))
  }
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => 'ios'
  },
  CapacitorHttp: {
    request: vi.fn(async () => ({ data: {} }))
  },
  registerPlugin: () => mockNative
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
import { LibraryProvider, useLibrary } from '../context/LibraryContext';
import { AudioProvider, useAudio } from '../context/AudioContext';
import TrackItem from '../components/TrackItem';
import FullscreenPlayer from '../components/FullscreenPlayer';
import PlaylistView from '../views/PlaylistView';
import App from '../App';

function SeedLargePlaylist({ playlist, tracks }) {
  const { setPlaylists, setAllTracks } = useLibrary();
  React.useEffect(() => {
    setAllTracks(tracks);
    setPlaylists([playlist]);
  }, [playlist, tracks, setAllTracks, setPlaylists]);
  return null;
}

function OpenFullscreenWithTrack({ track }) {
  const { setIsFullscreenOpen, playTrack } = useAudio();
  React.useEffect(() => {
    playTrack(track, [track], 0);
    setIsFullscreenOpen(true);
  }, []);
  return null;
}

describe('UI GPU/VRAM, compact thumbnails, progressive playlist, and responsive layout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ results: [] })
    }));
  });

  it('rewrites YouTube and Unsplash thumbnails to compact sizes while preserving other URLs', () => {
    expect(getCompactThumbnail('https://i.ytimg.com/vi/abc123def45/hq720.jpg')).toBe(
      'https://i.ytimg.com/vi/abc123def45/mqdefault.jpg'
    );
    expect(getCompactThumbnail('https://i.ytimg.com/vi/abc123def45/maxresdefault.jpg')).toBe(
      'https://i.ytimg.com/vi/abc123def45/mqdefault.jpg'
    );
    expect(getCompactThumbnail('https://i.ytimg.com/vi/abc123def45/sddefault.jpg')).toBe(
      'https://i.ytimg.com/vi/abc123def45/mqdefault.jpg'
    );
    expect(getCompactThumbnail('https://i.ytimg.com/vi/abc123def45/hqdefault.jpg')).toBe(
      'https://i.ytimg.com/vi/abc123def45/mqdefault.jpg'
    );
    expect(
      getCompactThumbnail('https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80')
    ).toBe('https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=160&auto=format&fit=crop&q=80');
    expect(getCompactThumbnail('https://cdn.example.com/art.png')).toBe('https://cdn.example.com/art.png');
    expect(getCompactThumbnail('')).toBe('');
  });

  it('renders lazy/async compact thumbnails in TrackItem and keeps full-res cover in FullscreenPlayer', async () => {
    const track = {
      id: 'hdVid123456',
      title: 'HD Track',
      artist: 'Artist HD',
      duration: 210,
      durationStr: '3:30',
      thumbnail: 'https://i.ytimg.com/vi/hdVid123456/hq720.jpg'
    };

    const { container } = render(
      <AuthProvider>
        <LibraryProvider>
          <AudioProvider>
            <TrackItem track={track} index={0} trackList={[track]} />
            <OpenFullscreenWithTrack track={track} />
            <FullscreenPlayer />
          </AudioProvider>
        </LibraryProvider>
      </AuthProvider>
    );

    const rowImg = container.querySelector('.apple-track-thumb');
    expect(rowImg.getAttribute('loading')).toBe('lazy');
    expect(rowImg.getAttribute('decoding')).toBe('async');
    expect(rowImg.getAttribute('src')).toBe('https://i.ytimg.com/vi/hdVid123456/mqdefault.jpg');

    await waitFor(() => {
      const fsImg = container.querySelector('.apple-fs-img');
      expect(fsImg).toBeTruthy();
      expect(fsImg.getAttribute('src')).toBe('https://i.ytimg.com/vi/hdVid123456/hq720.jpg');
      const aurora = container.querySelector('.apple-ambient-aurora');
      expect(aurora.style.backgroundImage).toContain('mqdefault.jpg');
    });
  });

  it('renders only the first 60 tracks initially in PlaylistView and loads more on button click', async () => {
    const tracks = Array.from({ length: 150 }, (_, i) => ({
      id: `trk-${i}`,
      title: `Track Number ${i}`,
      artist: 'Artist',
      duration: 180,
      durationStr: '3:00',
      thumbnail: 'https://i.ytimg.com/vi/trk00000000/hq720.jpg'
    }));
    const playlist = {
      id: 'pl-large-150',
      name: 'Large Playlist',
      description: '150 tracks',
      coverUrl: 'https://example.com/pl.jpg',
      trackIds: tracks.map((t) => t.id),
      isSystem: false,
      createdAt: Date.now()
    };

    const { container } = render(
      <AuthProvider>
        <LibraryProvider>
          <AudioProvider>
            <SeedLargePlaylist playlist={playlist} tracks={tracks} />
            <PlaylistView playlistId="pl-large-150" onOpenPasteModal={() => {}} />
          </AudioProvider>
        </LibraryProvider>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.apple-track-row').length).toBe(60);
    });

    const loadMoreBtn = screen.getByRole('button', { name: /Hiển thị thêm/i });
    expect(loadMoreBtn).toBeTruthy();

    fireEvent.click(loadMoreBtn);
    await waitFor(() => {
      expect(container.querySelectorAll('.apple-track-row').length).toBe(120);
    });
  });

  it('mounts only mobile chrome (no desktop Sidebar or PlayerBar) on mobile/iOS', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = (query) => ({
      matches: query.includes('max-width: 768px'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false
    });

    try {
      const { container } = render(<App />);

      await waitFor(() => {
        expect(container.querySelector('.apple-mobile-tabbar')).toBeTruthy();
      });

      expect(container.querySelector('.apple-sidebar')).toBeNull();
      expect(container.querySelector('.apple-floating-dock-wrapper')).toBeNull();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('opens track dropdown menu above sibling rows without content-visibility clipping and closes on selection', async () => {
    const appCss = fs.readFileSync(path.resolve(process.cwd(), 'src/App.css'), 'utf8');
    const rowRuleMatch = appCss.match(/\.apple-track-row\s*\{[^}]*\}/);
    expect(rowRuleMatch).toBeTruthy();
    expect(rowRuleMatch[0]).not.toMatch(/content-visibility\s*:\s*auto/);
    expect(appCss).toMatch(/\.apple-track-row\.menu-open\s*\{[^}]*z-index\s*:\s*\d+/);

    const track = {
      id: 'menuVid12345',
      title: 'Đám Cưới Cho Em',
      artist: 'Minh Huy',
      duration: 263,
      durationStr: '4:23',
      thumbnail: 'https://i.ytimg.com/vi/menuVid12345/hqdefault.jpg'
    };
    const playlist = {
      id: 'pl-my-list',
      name: 'Nhạc của tôi',
      description: '',
      coverUrl: '',
      trackIds: [],
      isSystem: false,
      createdAt: Date.now()
    };

    const { container } = render(
      <AuthProvider>
        <LibraryProvider>
          <AudioProvider>
            <SeedLargePlaylist playlist={playlist} tracks={[track]} />
            <TrackItem track={track} index={0} trackList={[track]} />
          </AudioProvider>
        </LibraryProvider>
      </AuthProvider>
    );

    const menuBtn = screen.getByRole('button', { name: 'Tùy chọn' });
    fireEvent.click(menuBtn);

    const row = container.querySelector('.apple-track-row');
    expect(row.classList.contains('menu-open')).toBe(true);
    expect(container.querySelector('.apple-dropdown-glass')).toBeTruthy();
    expect(screen.getByText('Thêm vào danh sách')).toBeTruthy();

    const targetPlBtn = await screen.findByRole('button', { name: 'Nhạc của tôi' });
    fireEvent.click(targetPlBtn);

    await waitFor(() => {
      expect(container.querySelector('.apple-dropdown-glass')).toBeNull();
      expect(row.classList.contains('menu-open')).toBe(false);
    });
  });
});
