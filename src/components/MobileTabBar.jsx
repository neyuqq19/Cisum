import React from 'react';
import { useLibrary } from '../context/LibraryContext';
import { PlayCircle, Search, Compass, PlusCircle } from 'lucide-react';

export default function MobileTabBar() {
  const { activeView, setActiveView, setIsCreateModalOpen } = useLibrary();

  return (
    <nav className="apple-mobile-tabbar">
      <button
        className={`apple-tab-btn ${activeView === 'home' ? 'active' : ''}`}
        onClick={() => setActiveView('home')}
      >
        <PlayCircle size={20} strokeWidth={1.5} />
        <span>Nghe ngay</span>
      </button>

      <button
        className={`apple-tab-btn ${activeView === 'search' ? 'active' : ''}`}
        onClick={() => setActiveView('search')}
      >
        <Search size={20} strokeWidth={1.5} />
        <span>Tìm kiếm</span>
      </button>

      <button
        className={`apple-tab-btn ${activeView === 'library' || activeView === 'liked-songs' || activeView.startsWith('pl-') ? 'active' : ''}`}
        onClick={() => setActiveView('library')}
      >
        <Compass size={20} strokeWidth={1.5} />
        <span>Thư viện</span>
      </button>

      <button
        className="apple-tab-btn"
        onClick={() => setIsCreateModalOpen(true)}
      >
        <PlusCircle size={20} strokeWidth={1.5} />
        <span>Tạo mới</span>
      </button>
    </nav>
  );
}
