import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  initializeDb, 
  getAllPlaylists, 
  getAllTracks, 
  savePlaylist, 
  deletePlaylist as dbDeletePlaylist,
  saveTrack 
} from '../services/db';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [playlists, setPlaylists] = useState([]);
  const [allTracks, setAllTracks] = useState([]);
  const [likedTrackIds, setLikedTrackIds] = useState(new Set());
  const [activeView, setActiveView] = useState('home'); // 'home' | 'search' | 'library' | playlistId
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Khởi tạo và nạp dữ liệu từ IndexedDB
  useEffect(() => {
    async function loadData() {
      try {
        await initializeDb();
        const pls = await getAllPlaylists();
        const trks = await getAllTracks();
        
        setPlaylists(pls);
        setAllTracks(trks);

        // Tìm playlist liked songs
        const likedPl = pls.find(p => p.id === 'liked-songs');
        if (likedPl && likedPl.trackIds) {
          setLikedTrackIds(new Set(likedPl.trackIds));
        }
      } catch (err) {
        console.error('Lỗi nạp database:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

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

    await savePlaylist(newPlaylist);
    setPlaylists(prev => [...prev, newPlaylist]);
    setActiveView(newId);
    return newPlaylist;
  };

  // Xóa playlist
  const deletePlaylist = async (id) => {
    const pl = playlists.find(p => p.id === id);
    if (pl?.isSystem) return; // Không xóa playlist hệ thống như Liked Songs
    
    await dbDeletePlaylist(id);
    setPlaylists(prev => prev.filter(p => p.id !== id));
    if (activeView === id) {
      setActiveView('home');
    }
  };

  // Cập nhật thông tin playlist
  const updatePlaylist = async (id, updates) => {
    const target = playlists.find(p => p.id === id);
    if (!target) return;

    const updated = { ...target, ...updates };
    await savePlaylist(updated);
    setPlaylists(prev => prev.map(p => p.id === id ? updated : p));
  };

  // Thêm bài hát vào playlist
  const addTrackToPlaylist = async (playlistId, track) => {
    // Lưu track vào DB tracks nếu chưa có
    await saveTrack(track);
    setAllTracks(prev => {
      if (!prev.some(t => t.id === track.id)) {
        return [...prev, track];
      }
      return prev;
    });

    // Cập nhật playlist
    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;

    if (!pl.trackIds.includes(track.id)) {
      const updatedTrackIds = [...pl.trackIds, track.id];
      const updated = { ...pl, trackIds: updatedTrackIds };
      await savePlaylist(updated);
      setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));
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

    // Nếu là playlist liked-songs, cập nhật likedTrackIds state
    if (playlistId === 'liked-songs') {
      setLikedTrackIds(prev => {
        const next = new Set(prev);
        next.delete(trackId);
        return next;
      });
    }
  };

  // Thả tim / Bỏ thích bài hát
  const toggleLikeTrack = async (track) => {
    if (!track) return;
    const isLiked = likedTrackIds.has(track.id);
    
    // Đảm bảo bài hát đã được lưu trong DB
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
  };

  // Nhập playlist từ bên ngoài (Spotify, YouTube, v.v.)
  const importPlaylist = async (newPlaylist, tracks = []) => {
    // 1. Lưu các bài hát vào IndexedDB
    for (const track of tracks) {
      await saveTrack(track);
    }
    setAllTracks(prev => {
      const map = new Map(prev.map(t => [t.id, t]));
      for (const track of tracks) {
        map.set(track.id, track);
      }
      return Array.from(map.values());
    });

    // 2. Lưu playlist vào IndexedDB
    await savePlaylist(newPlaylist);
    setPlaylists(prev => [newPlaylist, ...prev.filter(p => p.id !== newPlaylist.id)]);

    // 3. Điều hướng xem playlist vừa nhập
    setActiveView(newPlaylist.id);
    return newPlaylist;
  };

  return (
    <LibraryContext.Provider value={{
      playlists,
      allTracks,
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
      toggleLikeTrack
    }}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
