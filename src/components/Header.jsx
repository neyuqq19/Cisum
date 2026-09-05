import React from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAuth } from '../context/AuthContext';
import { ChevronLeft, ChevronRight, Search, Link as LinkIcon, Cloud } from 'lucide-react';

export default function Header({ onOpenPasteModal, onOpenSpotifyModal, onOpenFirebaseModal }) {
  const { activeView, setActiveView } = useLibrary();
  const { currentUser, isConfigured, isSyncing } = useAuth();

  return (
    <header className="apple-header">
      {/* Nav History */}
      <div className="apple-header-arrows">
        <button 
          className="apple-arrow-btn"
          onClick={() => setActiveView('home')}
          title="Trang chủ"
        >
          <ChevronLeft size={20} />
        </button>
        <button 
          className="apple-arrow-btn"
          onClick={() => setActiveView('search')}
          title="Tìm kiếm"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Center Search Pill */}
      <div className="apple-header-search-wrap">
        {activeView !== 'search' && (
          <button 
            className="apple-search-pill"
            onClick={() => setActiveView('search')}
          >
            <Search size={15} className="apple-search-icon" />
            <span>Tìm kiếm nghệ sĩ, bài hát...</span>
          </button>
        )}
      </div>

      {/* Right Controls: Nhập từ Spotify & Dán link YouTube & Firebase Cloud */}
      <div className="apple-header-right">
        {/* Nút Nhập từ Spotify */}
        <button 
          className="btn-spotify-sync"
          onClick={onOpenSpotifyModal}
          title="Đồng bộ playlist từ Spotify vào Cisum"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10A10 10 0 0 0 12 2zm4.586 14.424a.627.627 0 0 1-.86.208c-2.355-1.439-5.32-1.765-8.814-.967a.627.627 0 1 1-.28-1.222c3.824-.874 7.108-.506 9.746 1.118a.627.627 0 0 1 .208.863zm1.224-2.724a.784.784 0 0 1-1.077.258c-2.697-1.658-6.808-2.138-9.998-1.17a.784.784 0 1 1-.453-1.5c3.642-1.107 8.18-.574 11.27 1.335a.785.785 0 0 1 .258 1.077zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.94.94 0 1 1-.55-1.797c3.528-1.07 9.4-0.865 13.167 1.372a.94.94 0 0 1-.999 1.58z"/>
          </svg>
          <span className="btn-paste-text">Nhập từ Spotify</span>
        </button>

        {/* Nút Dán link YouTube */}
        <button 
          className="btn-apple-paste"
          onClick={onOpenPasteModal}
          title="Dán link bài hát YouTube"
        >
          <LinkIcon size={14} />
          <span className="btn-paste-text">Dán link YouTube</span>
        </button>

        {/* Nút Avatar / Firebase Cloud Sync */}
        <button 
          className={`apple-user-avatar-btn ${currentUser ? 'logged-in' : ''}`}
          onClick={onOpenFirebaseModal}
          title={currentUser ? `Tài khoản: ${currentUser.displayName || currentUser.email || 'Đã đăng nhập'}` : 'Đồng bộ Firebase Cloud'}
        >
          {currentUser?.photoURL ? (
            <img src={currentUser.photoURL} alt="Avatar" className="header-user-img" />
          ) : (
            <span className="header-user-letter">{currentUser ? (currentUser.displayName || 'U')[0].toUpperCase() : 'C'}</span>
          )}

          {/* Chấm hiển thị Cloud status */}
          <span className={`cloud-status-dot ${currentUser ? 'online' : isConfigured ? 'ready' : 'offline'}`} />
        </button>
      </div>
    </header>
  );
}
