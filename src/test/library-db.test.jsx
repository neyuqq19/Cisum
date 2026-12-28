import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import {
  getDb,
  getAllTracks,
  getAllPlaylists,
  saveTracksBatch,
  savePlaylistsBatch
} from '../services/db';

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

function LibraryProbe({ onReady }) {
  const lib = useLibrary();
  React.useEffect(() => {
    if (!lib.isLoading) onReady(lib);
  }, [lib, onReady]);
  return (
    <div>
      <span data-testid="track-count">{lib.allTracks.length}</span>
      <span data-testid="has-map">{lib.tracksById instanceof Map ? 'yes' : 'no'}</span>
    </div>
  );
}

describe('IndexedDB singleton/batch writes and O(1) tracksById lookup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reuses a single IndexedDB connection instance across calls', async () => {
    const db1 = await getDb();
    const db2 = await getDb();
    expect(db1).toBe(db2);
  });

  it('persists 150 tracks and 5 playlists accurately using batch transactions', async () => {
    const tracks = Array.from({ length: 150 }, (_, i) => ({
      id: `batch-trk-${i}`,
      title: `Batch Track ${i}`,
      artist: 'Artist',
      duration: 180,
      durationStr: '3:00',
      thumbnail: `https://i.ytimg.com/vi/batch${i}/hqdefault.jpg`
    }));
    const playlists = Array.from({ length: 5 }, (_, i) => ({
      id: `batch-pl-${i}`,
      name: `Batch Playlist ${i}`,
      description: 'Batch desc',
      coverUrl: '',
      trackIds: [`batch-trk-${i}`],
      isSystem: false,
      createdAt: Date.now()
    }));

    await saveTracksBatch(tracks);
    await savePlaylistsBatch(playlists);

    const savedTracks = await getAllTracks();
    const savedPlaylists = await getAllPlaylists();

    const savedTrackIds = new Set(savedTracks.map((t) => t.id));
    const savedPlaylistIds = new Set(savedPlaylists.map((p) => p.id));

    for (let i = 0; i < 150; i += 1) {
      expect(savedTrackIds.has(`batch-trk-${i}`)).toBe(true);
    }
    for (let i = 0; i < 5; i += 1) {
      expect(savedPlaylistIds.has(`batch-pl-${i}`)).toBe(true);
    }
  });

  it('exposes tracksById Map in LibraryProvider and persists imported tracks via importPlaylist', async () => {
    let latestLib = null;
    render(
      <AuthProvider>
        <LibraryProvider>
          <LibraryProbe onReady={(lib) => { latestLib = lib; }} />
        </LibraryProvider>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(latestLib).not.toBeNull();
    });

    expect(screen.getByTestId('has-map').textContent).toBe('yes');

    const importedTracks = Array.from({ length: 10 }, (_, i) => ({
      id: `sp-import-${i}`,
      title: `Imported ${i}`,
      artist: 'Spotify Artist',
      duration: 210,
      durationStr: '3:30',
      thumbnail: 'https://example.com/cover.jpg'
    }));
    const importedPlaylist = {
      id: 'pl-spotify-test',
      name: 'Spotify Test',
      description: 'Imported test',
      coverUrl: 'https://example.com/cover.jpg',
      trackIds: importedTracks.map((t) => t.id),
      isSystem: false,
      createdAt: Date.now()
    };

    await act(async () => {
      await latestLib.importPlaylist(importedPlaylist, importedTracks);
    });

    await waitFor(() => {
      expect(latestLib.tracksById.get('sp-import-9')?.title).toBe('Imported 9');
    });

    const persistedTracks = await getAllTracks();
    expect(persistedTracks.some((t) => t.id === 'sp-import-9')).toBe(true);
  });
});
