import React from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import { 
  PlayCircle, 
  Compass, 
  Search, 
  Library, 
  Heart, 
  Plus, 
  Music, 
  Trash2, 
  Disc3 
} from 'lucide-react';

export default function Sidebar() {
  const { 
    playlists, 
    activeView, 
    setActiveView, 
    setIsCreateModalOpen,
    deletePlaylist 
  } = useLibrary();

  const { isPlaying } = useAudio();
  const userPlaylists = playlists.filter(p => !p.isSystem);

  return (
    <aside className="apple-sidebar">
      {/* Brand Header */}
      <div className="apple-logo-wrap" onClick={() => setActiveView('home')}>
        <div className={`apple-logo-badge ${isPlaying ? 'logo-pulse' : ''}`}>
          <Disc3 size={22} color="#ffffff" className={isPlaying ? 'spin-slow' : ''} />
        </div>
        <div className="apple-brand-text">
          <span className="brand-name">Cisum</span>
          <span className="brand-sub">Music</span>
        </div>
      </div>

      {/* Main Apple Music Navigation */}
      <div className="sidebar-group">
        <span className="sidebar-group-title">KHÁM PHÁ</span>
        <nav className="apple-nav-list">
          <button 
            className={`apple-nav-btn ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => setActiveView('home')}
          >
            <PlayCircle size={18} className="nav-icon" />
            <span>Nghe ngay</span>
          </button>

          <button 
            className={`apple-nav-btn ${activeView === 'search' ? 'active' : ''}`}
            onClick={() => setActiveView('search')}
          >
            <Search size={18} className="nav-icon" />
            <span>Tìm kiếm bài hát</span>
          </button>

          <button 
            className={`apple-nav-btn ${activeView === 'library' ? 'active' : ''}`}
            onClick={() => setActiveView('library')}
          >
            <Compass size={18} className="nav-icon" />
            <span>Thư viện</span>
          </button>
        </nav>
      </div>

      {/* Thư viện cá nhân */}
      <div className="sidebar-group">
        <div className="group-title-row">
          <span className="sidebar-group-title">BỘ SƯU TẬP</span>
          <button 
            className="btn-add-playlist-mini"
            onClick={() => setIsCreateModalOpen(true)}
            title="Tạo playlist mới"
          >
            <Plus size={16} />
          </button>
        </div>

        <nav className="apple-nav-list">
          <button 
            className={`apple-nav-btn ${activeView === 'liked-songs' ? 'active' : ''}`}
            onClick={() => setActiveView('liked-songs')}
          >
            <div className="liked-badge-icon">
              <Heart size={14} fill="#ffffff" />
            </div>
            <span>Bài hát đã thích</span>
          </button>
        </nav>
      </div>

      {/* Danh sách Playlists */}
      <div className="sidebar-group flex-1-overflow">
        <span className="sidebar-group-title">DANH SÁCH PHÁT</span>
        <div className="apple-playlists-scroll">
          {userPlaylists.map(pl => (
            <div 
              key={pl.id}
              className={`apple-playlist-row ${activeView === pl.id ? 'active' : ''}`}
              onClick={() => setActiveView(pl.id)}
            >
              <span className="pl-row-name">{pl.name}</span>
              <button 
                className="btn-del-pl"
                title="Xóa danh sách"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Bạn có chắc muốn xóa playlist "${pl.name}"?`)) {
                    deletePlaylist(pl.id);
                  }
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {userPlaylists.length === 0 && (
            <div className="empty-hint">Chưa có playlist cá nhân. Bấm "+" để tạo!</div>
          )}
        </div>
      </div>
    </aside>
  );
}
