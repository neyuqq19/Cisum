import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  initializeDb, 
  getAllPlaylists, 
  getAllTracks, 
  savePlaylist, 
  savePlaylistsBatch,
  deletePlaylist as dbDeletePlaylist,
  saveTrack,
  saveTracksBatch
} from '../services/db';
import { useAuth } from './AuthContext';
import { 
  subscribeUserPlaylists, 
  subscribeUserTracks, 
  syncPlaylistToFirestore, 
  deletePlaylistFromFirestore, 
  syncTrackToFirestore, 
  uploadAllLocalToFirestore 
} from '../services/firebase';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const { currentUser, setIsSyncing } = useAuth();
  const [playlists, setPlaylists] = useState([]);
  const [allTracks, setAllTracks] = useState([]);
  const [likedTrackIds, setLikedTrackIds] = useState(new Set());
  const [activeView, setActiveView] = useState('home'); // 'home' | 'search' | 'library' | playlistId
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Tham chiếu để tránh vòng lặp snapshot
  const isSyncingFromCloudRef = useRef(false);

  // 1. Khởi tạo và nạp dữ liệu từ IndexedDB cục bộ (Offline-first 0ms)
  useEffect(() => {
    async function loadData() {
      try {
        await initializeDb();
        const pls = await getAllPlaylists();
        const trks = await getAllTracks();
        
        setPlaylists(pls);
        setAllTracks(trks);

        const likedPl = pls.find(p => p.id === 'liked-songs');
        if (likedPl && likedPl.trackIds) {
          setLikedTrackIds(new Set(likedPl.trackIds));
        }
      } catch (err) {
        console.error('Lỗi nạp database IndexedDB:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  // 2. Lắng nghe Real-time Sync từ Cloud Firestore khi người dùng đăng nhập
  useEffect(() => {
    if (!currentUser?.uid) return;

    setIsSyncing(true);
    let unsubPlaylists = () => {};
    let unsubTracks = () => {};

    // Lắng nghe thay đổi Playlists từ Cloud
    unsubPlaylists = subscribeUserPlaylists(currentUser.uid, async (cloudPlaylists) => {
      if (cloudPlaylists && cloudPlaylists.length > 0) {
        isSyncingFromCloudRef.current = true;
        setPlaylists(cloudPlaylists);
        
        // Cập nhật liked songs
        const likedPl = cloudPlaylists.find(p => p.id === 'liked-songs');
        if (likedPl && likedPl.trackIds) {
          setLikedTrackIds(new Set(likedPl.trackIds));
        }

        // Lưu vào IndexedDB theo lô để cache
        await savePlaylistsBatch(cloudPlaylists);
        setTimeout(() => { isSyncingFromCloudRef.current = false; }, 300);
      } else {
        // Nếu cloud chưa có dữ liệu gì (người dùng mới đăng nhập), đẩy dữ liệu local hiện tại lên Cloud
        const localPls = await getAllPlaylists();
        const localTrks = await getAllTracks();
        if (localPls.length > 0) {
          await uploadAllLocalToFirestore(currentUser.uid, localPls, localTrks, currentUser);
        }
      }
      setIsSyncing(false);
    });

    // Lắng nghe thay đổi Tracks từ Cloud
    unsubTracks = subscribeUserTracks(currentUser.uid, async (cloudTracks) => {
      if (cloudTracks && cloudTracks.length > 0) {
        setAllTracks(cloudTracks);
        await saveTracksBatch(cloudTracks);
      }
    });

    return () => {
      unsubPlaylists();
      unsubTracks();
      setIsSyncing(false);
    };
  }, [currentUser]);

  // Đẩy thủ công toàn bộ dữ liệu local lên Cloud
  const uploadLocalDataToCloud = async () => {
    if (!currentUser?.uid) return;
    setIsSyncing(true);
    try {
      const currentPls = playlists.length > 0 ? playlists : await getAllPlaylists();
      const currentTrks = allTracks.length > 0 ? allTracks : await getAllTracks();
      await uploadAllLocalToFirestore(currentUser.uid, currentPls, currentTrks, currentUser);
    } catch (err) {
      console.error('Lỗi đẩy dữ liệu lên Firestore:', err);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  // Tạo playlist mới
  const createPlaylist = async (name, description = '', coverUrl = '') => {
    const newId = 'pl-' + Date.now();
    const defaultCover = coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80';
    
    const newPlaylist = {
      id: newId,
      name: name || 'Danh sách phát của tôi',
      description: description || 'Playlist cá nhân tạo bởi Cisum',
      coverUrl: defaultCover,
      trackIds: [],
      isSystem: false,
      createdAt: Date.now()
    };

    // 1. Lưu Local
    await savePlaylist(newPlaylist);
    setPlaylists(prev => [...prev, newPlaylist]);
    setActiveView(newId);

    // 2. Đồng bộ Firestore nếu đã đăng nhập
    if (currentUser?.uid) {
      syncPlaylistToFirestore(currentUser.uid, newPlaylist).catch(console.error);
    }

    return newPlaylist;
  };

  // Xóa playlist
  const deletePlaylist = async (id) => {
    const pl = playlists.find(p => p.id === id);
    if (pl?.isSystem) return;
    
    await dbDeletePlaylist(id);
    setPlaylists(prev => prev.filter(p => p.id !== id));
    if (activeView === id) {
      setActiveView('home');
    }

    if (currentUser?.uid) {
      deletePlaylistFromFirestore(currentUser.uid, id).catch(console.error);
    }
  };

  // Cập nhật thông tin playlist
  const updatePlaylist = async (id, updates) => {
    const target = playlists.find(p => p.id === id);
    if (!target) return;

    const updated = { ...target, ...updates };
    await savePlaylist(updated);
    setPlaylists(prev => prev.map(p => p.id === id ? updated : p));

    if (currentUser?.uid) {
      syncPlaylistToFirestore(currentUser.uid, updated).catch(console.error);
    }
  };

  // Thêm bài hát vào playlist
  const addTrackToPlaylist = async (playlistId, track) => {
    await saveTrack(track);
    setAllTracks(prev => {
      if (!prev.some(t => t.id === track.id)) {
        return [...prev, track];
      }
      return prev;
    });

    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;

    if (!pl.trackIds.includes(track.id)) {
      const updatedTrackIds = [...pl.trackIds, track.id];
      const updated = { ...pl, trackIds: updatedTrackIds };
      await savePlaylist(updated);
      setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));

      if (currentUser?.uid) {
        syncTrackToFirestore(currentUser.uid, track).catch(console.error);
        syncPlaylistToFirestore(currentUser.uid, updated).catch(console.error);
      }
    }
  };

  // Xóa bài hát khỏi playlist
  const removeTrackFromPlaylist = async (playlistId, trackId) => {
    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;

    const updatedTrackIds = pl.trackIds.filter(id => id !== trackId);
    const updated = { ...pl, trackIds: updatedTrackIds };
    await savePlaylist(updated);
    setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));

    if (playlistId === 'liked-songs') {
      setLikedTrackIds(prev => {
        const next = new Set(prev);
        next.delete(trackId);
        return next;
      });
    }

    if (currentUser?.uid) {
      syncPlaylistToFirestore(currentUser.uid, updated).catch(console.error);
    }
  };

  // Thả tim / Bỏ thích bài hát
  const toggleLikeTrack = async (track) => {
    if (!track) return;
    const isLiked = likedTrackIds.has(track.id);
    
    await saveTrack(track);
    setAllTracks(prev => {
      if (!prev.some(t => t.id === track.id)) return [...prev, track];
      return prev;
    });

    const likedPl = playlists.find(p => p.id === 'liked-songs');
    if (!likedPl) return;

    let updatedIds;
    if (isLiked) {
      updatedIds = (likedPl.trackIds || []).filter(id => id !== track.id);
      setLikedTrackIds(prev => {
        const next = new Set(prev);
        next.delete(track.id);
        return next;
      });
    } else {
      updatedIds = [track.id, ...(likedPl.trackIds || [])];
      setLikedTrackIds(prev => new Set(prev).add(track.id));
    }

    const updatedPl = { ...likedPl, trackIds: updatedIds };
    await savePlaylist(updatedPl);
    setPlaylists(prev => prev.map(p => p.id === 'liked-songs' ? updatedPl : p));

    if (currentUser?.uid) {
      syncTrackToFirestore(currentUser.uid, track).catch(console.error);
      syncPlaylistToFirestore(currentUser.uid, updatedPl).catch(console.error);
    }
  };

  // Nhập playlist từ bên ngoài (Spotify, YouTube, v.v.)
  const importPlaylist = async (newPlaylist, tracks = []) => {
    if (tracks.length > 0) {
      await saveTracksBatch(tracks);
    }
    setAllTracks(prev => {
      const map = new Map(prev.map(t => [t.id, t]));
      for (const track of tracks) {
        map.set(track.id, track);
      }
      return Array.from(map.values());
    });

    await savePlaylist(newPlaylist);
    setPlaylists(prev => [newPlaylist, ...prev.filter(p => p.id !== newPlaylist.id)]);
    setActiveView(newPlaylist.id);

    if (currentUser?.uid) {
      uploadAllLocalToFirestore(currentUser.uid, [newPlaylist], tracks).catch(console.error);
    }

    return newPlaylist;
  };

  const tracksById = useMemo(
    () => new Map(allTracks.map(t => [t.id, t])),
    [allTracks]
  );

  const contextValue = useMemo(() => ({
    playlists,
    allTracks,
    tracksById,
    likedTrackIds,
    activeView,
    isLoading,
    isCreateModalOpen,
    setPlaylists,
    setAllTracks,
    setActiveView,
    setIsCreateModalOpen,
    createPlaylist,
    importPlaylist,
    deletePlaylist,
    updatePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    toggleLikeTrack,
    uploadLocalDataToCloud
  }), [
    playlists,
    allTracks,
    tracksById,
    likedTrackIds,
    activeView,
    isLoading,
    isCreateModalOpen,
    currentUser
  ]);

  return (
    <LibraryContext.Provider value={contextValue}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
