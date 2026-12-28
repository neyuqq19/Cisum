import React, { useState, useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { AudioProvider } from './context/AudioContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { isNativeIOS } from './services/nativeAudio';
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

function useIsMobile() {
  const getInitial = () => {
    if (isNativeIOS()) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 768px)').matches;
    }
    return false;
  };

  const [isMobile, setIsMobile] = useState(getInitial);

  useEffect(() => {
    if (isNativeIOS() || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 768px)');
    const handleChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener?.(handleChange);
    return () => mq.removeListener?.(handleChange);
  }, []);

  return isMobile;
}

function MainAppContent() {
  const { activeView } = useLibrary();
  const isMobile = useIsMobile();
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
      {/* Sidebar chỉ mount cho Desktop / iPad */}
      {!isMobile && <Sidebar />}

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

      {/* 4. Floating Capsule Player Bar chỉ mount cho Desktop */}
      {!isMobile && <PlayerBar />}

      {/* 5-6. Mini Player & Bottom Navigation Tab Bar chỉ mount cho Mobile / iOS */}
      {isMobile && <MiniPlayer />}
      {isMobile && <MobileTabBar />}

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
