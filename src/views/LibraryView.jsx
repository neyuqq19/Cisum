import React, { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import PlaylistCard from '../components/PlaylistCard';
import { Plus, Heart } from 'lucide-react';

export default function LibraryView({ onOpenSpotifyModal }) {
  const { playlists, setActiveView, setIsCreateModalOpen } = useLibrary();
  const [filter, setFilter] = useState('all');

  const userPlaylists = playlists.filter(p => !p.isSystem);
  const likedPl = playlists.find(p => p.id === 'liked-songs');

  return (
    <div className="apple-library-view">
      {/* Header */}
      <div className="apple-lib-header">
        <h1 className="apple-page-title">Thư viện</h1>
        
        <div className="apple-lib-header-actions">
          {/* Nút Nhập từ Spotify */}
          <button 
            className="btn-spotify-sync-small"
            onClick={onOpenSpotifyModal}
            title="Nhập playlist từ Spotify"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10A10 10 0 0 0 12 2zm4.586 14.424a.627.627 0 0 1-.86.208c-2.355-1.439-5.32-1.765-8.814-.967a.627.627 0 1 1-.28-1.222c3.824-.874 7.108-.506 9.746 1.118a.627.627 0 0 1 .208.863zm1.224-2.724a.784.784 0 0 1-1.077.258c-2.697-1.658-6.808-2.138-9.998-1.17a.784.784 0 1 1-.453-1.5c3.642-1.107 8.18-.574 11.27 1.335a.785.785 0 0 1 .258 1.077zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.94.94 0 1 1-.55-1.797c3.528-1.07 9.4-0.865 13.167 1.372a.94.94 0 0 1-.999 1.58z"/>
            </svg>
            <span>Nhập từ Spotify</span>
          </button>

          <button 
            className="btn-apple-primary"
            onClick={() => setIsCreateModalOpen(true)}
            title="Tạo playlist mới"
          >
            <Plus size={16} />
            <span>Tạo Playlist</span>
          </button>
        </div>
      </div>

      {/* Segmented Control Filter Pills */}
      <div className="apple-segmented-control">
        <button 
          className={`apple-segment-pill ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          Tất cả
        </button>
        <button 
          className={`apple-segment-pill ${filter === 'playlists' ? 'active' : ''}`}
          onClick={() => setFilter('playlists')}
        >
          Danh sách phát ({userPlaylists.length})
        </button>
      </div>

      {/* Grid of Playlists */}
      <div className="apple-cards-grid">
        {/* Liked Songs Special Card */}
        {filter === 'all' && likedPl && (
          <div 
            className="apple-playlist-card apple-liked-special-card"
            onClick={() => setActiveView('liked-songs')}
          >
            <div className="apple-card-artwork apple-liked-artwork">
              <Heart size={44} fill="#ffffff" />
            </div>
            <div className="apple-card-meta">
              <h3 className="apple-card-title">Bài hát đã thích</h3>
              <p className="apple-card-desc">{likedPl.trackIds?.length || 0} bài hát đã thả tim</p>
            </div>
          </div>
        )}

        {/* User Playlists */}
        {userPlaylists.map(pl => (
          <PlaylistCard key={pl.id} playlist={pl} />
        ))}

        {/* Create New Card */}
        <div 
          className="apple-playlist-card apple-create-card"
          onClick={() => setIsCreateModalOpen(true)}
        >
          <div className="apple-create-inner">
            <Plus size={36} color="rgba(255,255,255,0.4)" />
            <span>Tạo danh sách mới</span>
          </div>
        </div>
      </div>
    </div>
  );
}
