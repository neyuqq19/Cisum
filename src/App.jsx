import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { AudioProvider } from './context/AudioContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import MobileTabBar from './components/MobileTabBar';
import PlayerBar from './components/PlayerBar';
import MiniPlayer from './components/MiniPlayer';
import FullscreenPlayer from './components/FullscreenPlayer';
import CreatePlaylistModal from './components/CreatePlaylistModal';
import PasteLinkModal from './components/PasteLinkModal';
import SpotifyImportModal from './components/SpotifyImportModal';
import FirebaseModal from './components/FirebaseModal';

import HomeView from './views/HomeView';
import SearchView from './views/SearchView';
import PlaylistView from './views/PlaylistView';
import LibraryView from './views/LibraryView';

import './index.css';
import './App.css';

function MainAppContent() {
  const { activeView } = useLibrary();
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [isSpotifyModalOpen, setIsSpotifyModalOpen] = useState(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);

  // Render view tương ứng
  const renderCurrentView = () => {
    if (activeView === 'home') {
      return (
        <HomeView 
          onOpenPasteModal={() => setIsPasteModalOpen(true)} 
          onOpenSpotifyModal={() => setIsSpotifyModalOpen(true)}
        />
      );
    }
    if (activeView === 'search') {
      return <SearchView />;
    }
    if (activeView === 'library') {
      return (
        <LibraryView 
          onOpenSpotifyModal={() => setIsSpotifyModalOpen(true)}
        />
      );
    }
    // Liked songs hoặc playlist cụ thể
    return (
      <PlaylistView 
        playlistId={activeView} 
        onOpenPasteModal={() => setIsPasteModalOpen(true)} 
      />
    );
  };

  return (
    <div className="apple-app-layout">
      {/* 1. Living Dynamic Liquid Aurora Background */}
      <div className="liquid-aurora-bg">
        <div className="aurora-blob blob-1" />
        <div className="aurora-blob blob-2" />
        <div className="aurora-blob blob-3" />
      </div>

      {/* 2. Apple Sidebar cho Desktop / iPad */}
      <Sidebar />

      {/* 3. Khu vực nội dung chính */}
      <main className="apple-main-content">
        <Header 
          onOpenPasteModal={() => setIsPasteModalOpen(true)} 
          onOpenSpotifyModal={() => setIsSpotifyModalOpen(true)}
          onOpenFirebaseModal={() => setIsFirebaseModalOpen(true)}
        />
        <div className="apple-scroll-viewport">
          {renderCurrentView()}
        </div>
      </main>

      {/* 4. Floating Capsule Player Bar cho Desktop */}
      <PlayerBar />

      {/* 5. Mini Player nổi cho Mobile / iOS */}
      <MiniPlayer />

      {/* 6. Bottom Navigation Tab Bar cho iOS */}
      <MobileTabBar />

      {/* 7. Màn hình phát nhạc toàn màn hình (Apple Music Fullscreen Now Playing) */}
      <FullscreenPlayer />

      {/* 8. Các Popup / Modals */}
      <CreatePlaylistModal />
      <PasteLinkModal 
        isOpen={isPasteModalOpen} 
        onClose={() => setIsPasteModalOpen(false)} 
      />
      <SpotifyImportModal 
        isOpen={isSpotifyModalOpen} 
        onClose={() => setIsSpotifyModalOpen(false)} 
      />
      <FirebaseModal 
        isOpen={isFirebaseModalOpen} 
        onClose={() => setIsFirebaseModalOpen(false)} 
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <LibraryProvider>
        <AudioProvider>
          <MainAppContent />
        </AudioProvider>
      </LibraryProvider>
    </AuthProvider>
  );
}
