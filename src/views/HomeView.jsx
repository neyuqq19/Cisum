import React, { useState, useEffect } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import PlaylistCard from '../components/PlaylistCard';
import TrackItem from '../components/TrackItem';
import { apiUrl } from '../services/nativeAudio';
import { getCompactThumbnail } from '../utils/thumbnails';
import { Heart, Play, Search, Link as LinkIcon } from 'lucide-react';

export default function HomeView({ onOpenPasteModal }) {
  const { playlists, allTracks, tracksById, setActiveView } = useLibrary();
  const { playTrack } = useAudio();
  const [trendingTracks, setTrendingTracks] = useState([]);

  useEffect(() => {
    async function fetchTrending() {
      try {
        const res = await fetch(apiUrl('/api/trending'));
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
      .map(id => tracksById.get(id))
      .filter(Boolean);

    if (likedSongs.length > 0) {
      playTrack(likedSongs[0], likedSongs);
    }
  };

  return (
    <div className="apple-home-view">
      {/* Listen Now */}
      <section className="apple-home-hero">
        <h1 className="apple-home-title">Nghe ngay</h1>

        <div className="apple-quick-grid">
          <div
            className="apple-quick-tile"
            onClick={() => setActiveView('liked-songs')}
          >
            <div className="quick-icon-squircle">
              <Heart size={18} strokeWidth={1.5} fill="currentColor" />
            </div>
            <div className="quick-text-box">
              <span className="quick-title">Bài hát đã thích</span>
              <span className="quick-sub">{likedPl?.trackIds?.length || 0} bài</span>
            </div>
            <button
              className="quick-play-pill"
              onClick={handlePlayLiked}
              title="Phát danh sách"
              aria-label="Phát Bài hát đã thích"
            >
              <Play size={14} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 1 }} />
            </button>
          </div>

          {userPlaylists.slice(0, 5).map(pl => (
            <div
              key={pl.id}
              className="apple-quick-tile"
              onClick={() => setActiveView(pl.id)}
            >
              <img
                src={getCompactThumbnail(pl.coverUrl)}
                alt=""
                className="quick-thumb-squircle"
                loading="lazy"
                decoding="async"
              />
              <div className="quick-text-box">
                <span className="quick-title">{pl.name}</span>
                <span className="quick-sub">{pl.trackIds?.length || 0} bài</span>
              </div>
              <button
                className="quick-play-pill"
                aria-label={`Mở ${pl.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveView(pl.id);
                }}
              >
                <Play size={14} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 1 }} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Playlists */}
      <section className="apple-home-section">
        <div className="apple-section-header">
          <h2>Danh sách phát</h2>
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

      {/* Trending on YouTube */}
      <section className="apple-home-section">
        <div className="apple-section-header">
          <div className="apple-badge-title-row">
            <h2>Thịnh hành hôm nay</h2>
            <span className="apple-source-tag">YouTube</span>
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

      {/* Action Card */}
      <section className="apple-spotlight-banner">
        <div className="spotlight-content">
          <div className="spotlight-copy">
            <h3>Thêm nhạc từ YouTube</h3>
            <p>
              Tìm kiếm trực tiếp hoặc dán liên kết video để thêm bài hát vào thư viện cá nhân của bạn.
            </p>
          </div>
          <div className="spotlight-actions">
            <button className="btn-primary" onClick={() => setActiveView('search')}>
              <Search size={16} strokeWidth={1.5} />
              <span>Tìm kiếm</span>
            </button>
            <button className="btn-secondary" onClick={onOpenPasteModal}>
              <LinkIcon size={16} strokeWidth={1.5} />
              <span>Dán link</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
