import React, { useState, useEffect } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import PlaylistCard from '../components/PlaylistCard';
import TrackItem from '../components/TrackItem';
import { Heart, Play, Search, Link as LinkIcon, Sparkles, Disc3 } from 'lucide-react';

export default function HomeView({ onOpenPasteModal }) {
  const { playlists, allTracks, setActiveView } = useLibrary();
  const { playTrack } = useAudio();
  const [trendingTracks, setTrendingTracks] = useState([]);

  // Lời chào Apple Music
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Chào buổi sáng';
    if (hour < 18) return 'Chào buổi chiều';
    return 'Chào buổi tối';
  };

  useEffect(() => {
    async function fetchTrending() {
      try {
        const res = await fetch('/api/trending');
        if (res.ok) {
          const data = await res.json();
          if (data.results?.length) setTrendingTracks(data.results);
        }
      } catch (e) {}
    }
    fetchTrending();
  }, []);

  const likedPl = playlists.find(p => p.id === 'liked-songs');
  const userPlaylists = playlists.filter(p => !p.isSystem);

  const handlePlayLiked = (e) => {
    e.stopPropagation();
    const likedSongs = (likedPl?.trackIds || [])
      .map(id => allTracks.find(t => t.id === id))
      .filter(Boolean);

    if (likedSongs.length > 0) {
      playTrack(likedSongs[0], likedSongs);
    }
  };

  return (
    <div className="apple-home-view">
      {/* Top Section: Nghe Ngay (Listen Now) */}
      <section className="apple-home-hero">
        <div className="apple-greeting-tag">{getGreeting()}</div>
        <h1 className="apple-home-title">Nghe ngay</h1>

        {/* Quick Spotlight Squircle Grid */}
        <div className="apple-quick-grid">
          {/* Liked Songs Special Tile */}
          <div 
            className="apple-quick-tile liked-quick-tile"
            onClick={() => setActiveView('liked-songs')}
          >
            <div className="quick-icon-squircle">
              <Heart size={26} fill="#ffffff" />
            </div>
            <div className="quick-text-box">
              <span className="quick-title">Bài hát đã thích</span>
              <span className="quick-sub">{likedPl?.trackIds?.length || 0} bài hát</span>
            </div>
            <button 
              className="quick-play-pill"
              onClick={handlePlayLiked}
              title="Phát danh sách"
            >
              <Play size={16} fill="#ffffff" style={{ marginLeft: 2 }} />
            </button>
          </div>

          {/* User Playlists Tiles */}
          {userPlaylists.slice(0, 5).map(pl => (
            <div 
              key={pl.id} 
              className="apple-quick-tile"
              onClick={() => setActiveView(pl.id)}
            >
              <img src={pl.coverUrl} alt="" className="quick-thumb-squircle" />
              <div className="quick-text-box">
                <span className="quick-title">{pl.name}</span>
                <span className="quick-sub">{pl.trackIds?.length || 0} bài hát</span>
              </div>
              <button 
                className="quick-play-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveView(pl.id);
                }}
              >
                <Play size={16} fill="#ffffff" style={{ marginLeft: 2 }} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Playlists Section */}
      <section className="apple-home-section">
        <div className="apple-section-header">
          <h2>Danh sách phát chọn lọc</h2>
          <button className="apple-see-all-link" onClick={() => setActiveView('library')}>
            Xem tất cả
          </button>
        </div>
        <div className="apple-cards-grid">
          {playlists.map(pl => (
            <PlaylistCard key={pl.id} playlist={pl} />
          ))}
        </div>
      </section>

      {/* Trending on YouTube Section */}
      <section className="apple-home-section">
        <div className="apple-section-header">
          <div className="apple-badge-title-row">
            <h2>Thịnh hành hôm nay</h2>
            <span className="apple-coral-badge">YOUTUBE</span>
          </div>
          <button className="apple-see-all-link" onClick={() => setActiveView('search')}>
            Tìm thêm
          </button>
        </div>

        <div className="apple-tracklist-rows">
          {(trendingTracks.length > 0 ? trendingTracks.slice(0, 8) : allTracks.slice(0, 8)).map((track, idx) => (
            <TrackItem 
              key={track.id} 
              track={track} 
              index={idx}
              trackList={trendingTracks.length > 0 ? trendingTracks : allTracks}
            />
          ))}
        </div>
      </section>

      {/* Apple Music Style Feature Banner */}
      <section className="apple-spotlight-banner">
        <div className="spotlight-content">
          <span className="spotlight-sub">KHÁM PHÁ VÔ TẬN</span>
          <h3>Thêm bất kỳ giai điệu nào vào bộ sưu tập</h3>
          <p>
            Tìm kiếm mọi bài hát từ YouTube hoặc dán link video để nghe ngay lập tức trên giao diện Apple Music lỏng động!
          </p>
          <div className="spotlight-actions">
            <button className="btn-apple-primary" onClick={() => setActiveView('search')}>
              <Search size={16} />
              <span>Tìm kiếm YouTube</span>
            </button>
            <button className="btn-apple-glass" onClick={onOpenPasteModal}>
              <LinkIcon size={16} />
              <span>Dán link trực tiếp</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
