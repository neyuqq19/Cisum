import React from 'react';
import { useLibrary } from '../context/LibraryContext';
import {
  PlayCircle,
  Compass,
  Search,
  Heart,
  Plus,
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

  const userPlaylists = playlists.filter(p => !p.isSystem);

  return (
    <aside className="apple-sidebar">
      {/* Brand Header */}
      <div className="apple-logo-wrap" onClick={() => setActiveView('home')}>
        <div className="apple-logo-badge">
          <Disc3 size={16} strokeWidth={1.5} />
        </div>
        <div className="apple-brand-text">
          <span className="brand-name">Cisum</span>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="sidebar-group">
        <span className="sidebar-group-title">Khám phá</span>
        <nav className="apple-nav-list">
          <button
            className={`apple-nav-btn ${activeView === 'home' ? 'active' : ''}`}
            onClick={() => setActiveView('home')}
          >
            <span className="nav-icon-slot">
              <PlayCircle size={16} strokeWidth={1.5} />
            </span>
            <span>Nghe ngay</span>
          </button>

          <button
            className={`apple-nav-btn ${activeView === 'search' ? 'active' : ''}`}
            onClick={() => setActiveView('search')}
          >
            <span className="nav-icon-slot">
              <Search size={16} strokeWidth={1.5} />
            </span>
            <span>Tìm kiếm</span>
          </button>

          <button
            className={`apple-nav-btn ${activeView === 'library' ? 'active' : ''}`}
            onClick={() => setActiveView('library')}
          >
            <span className="nav-icon-slot">
              <Compass size={16} strokeWidth={1.5} />
            </span>
            <span>Thư viện</span>
          </button>
        </nav>
      </div>

      {/* Personal Library */}
      <div className="sidebar-group">
        <div className="group-title-row">
          <span className="sidebar-group-title">Bộ sưu tập</span>
          <button
            className="btn-add-playlist-mini"
            onClick={() => setIsCreateModalOpen(true)}
            title="Tạo danh sách mới"
            aria-label="Tạo danh sách mới"
          >
            <Plus size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav className="apple-nav-list">
          <button
            className={`apple-nav-btn ${activeView === 'liked-songs' ? 'active' : ''}`}
            onClick={() => setActiveView('liked-songs')}
          >
            <span className={`nav-icon-slot ${activeView === 'liked-songs' ? 'nav-icon-accent' : ''}`}>
              <Heart size={16} strokeWidth={1.5} fill={activeView === 'liked-songs' ? 'currentColor' : 'none'} />
            </span>
            <span>Bài hát đã thích</span>
          </button>
        </nav>
      </div>

      {/* Playlists */}
      <div className="sidebar-group flex-1-overflow">
        <span className="sidebar-group-title">Danh sách phát</span>
        <div className="apple-playlists-scroll">
          {userPlaylists.map(pl => (
            <div
              key={pl.id}
              className={`apple-playlist-row ${activeView === pl.id ? 'active' : ''}`}
              onClick={() => setActiveView(pl.id)}
            >
              <span className="pl-row-name">{pl.name}</span>
              <span className="pl-row-count">{pl.trackIds?.length || 0}</span>
              <button
                className="btn-del-pl"
                title="Xóa danh sách"
                aria-label={`Xóa ${pl.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Bạn có chắc muốn xóa playlist "${pl.name}"?`)) {
                    deletePlaylist(pl.id);
                  }
                }}
              >
                <Trash2 size={14} strokeWidth={1.5} />
              </button>
            </div>
          ))}
          {userPlaylists.length === 0 && (
            <div className="empty-hint">Chưa có danh sách phát. Nhấn + để tạo</div>
          )}
        </div>
      </div>
    </aside>
  );
}
