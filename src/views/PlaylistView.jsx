import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import TrackItem from '../components/TrackItem';
import { Play, Pause, Shuffle, Heart, Trash2, Plus, Clock, Music2, Search } from 'lucide-react';

const PLAYLIST_PAGE_SIZE = 60;

export default function PlaylistView({ playlistId, onOpenPasteModal }) {
  const { playlists, tracksById, deletePlaylist, setActiveView } = useLibrary();
  const { currentTrack, isPlaying, playTrack, togglePlay, setShuffleMode } = useAudio();
  const [visibleCount, setVisibleCount] = useState(PLAYLIST_PAGE_SIZE);
  const loadMoreRef = useRef(null);

  const playlist = playlists.find(p => p.id === playlistId);

  const playlistTracks = useMemo(
    () => (playlist?.trackIds || []).map(id => tracksById.get(id)).filter(Boolean),
    [playlist?.trackIds, tracksById]
  );

  useEffect(() => {
    setVisibleCount(PLAYLIST_PAGE_SIZE);
  }, [playlistId]);

  const hasMore = visibleCount < playlistTracks.length;

  useEffect(() => {
    if (!hasMore || typeof IntersectionObserver === 'undefined') return;
    const node = loadMoreRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => prev + PLAYLIST_PAGE_SIZE);
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, playlistTracks.length]);

  if (!playlist) {
    return (
      <div className="apple-empty-state">
        <h2>Không tìm thấy danh sách phát</h2>
        <button className="btn-primary" onClick={() => setActiveView('home')}>Về trang chủ</button>
      </div>
    );
  }

  const visibleTracks = playlistTracks.slice(0, visibleCount);
  const remainingCount = playlistTracks.length - visibleTracks.length;

  const isCurrentPlaying = isPlaying && playlistTracks.some(t => t.id === currentTrack?.id);

  const handlePlayAll = () => {
    if (playlistTracks.length === 0) return;
    if (isCurrentPlaying) {
      togglePlay();
    } else {
      playTrack(playlistTracks[0], playlistTracks);
    }
  };

  const handleShufflePlay = () => {
    if (playlistTracks.length === 0) return;
    setShuffleMode(true);
    const startIdx = Math.floor(Math.random() * playlistTracks.length);
    playTrack(playlistTracks[startIdx], playlistTracks, startIdx);
  };

  const isLikedPlaylist = playlist.id === 'liked-songs';

  return (
    <div className="apple-playlist-view">
      {/* Hero */}
      <div className="apple-hero-container">
        <div className="apple-hero-art-box">
          {isLikedPlaylist ? (
            <div className="apple-liked-hero-cover">
              <Heart size={56} strokeWidth={1.5} fill="currentColor" />
            </div>
          ) : (
            <img
              src={playlist.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80'}
              alt={playlist.name}
              className="apple-hero-art-img"
              decoding="async"
            />
          )}
        </div>

        <div className="apple-hero-details">
          <span className="apple-playlist-badge">Danh sách phát</span>
          <h1 className="apple-hero-title">{playlist.name}</h1>
          {playlist.description && <p className="apple-hero-desc">{playlist.description}</p>}
          <div className="apple-hero-meta">
            <span className="apple-meta-creator">Cisum</span>
            <span className="meta-bullet">·</span>
            <span className="tabular-nums">{playlistTracks.length} bài</span>
          </div>

          <div className="apple-hero-buttons">
            <button
              className="btn-primary"
              onClick={handlePlayAll}
              disabled={playlistTracks.length === 0}
            >
              {isCurrentPlaying ? <Pause size={16} strokeWidth={1.5} fill="currentColor" /> : <Play size={16} strokeWidth={1.5} fill="currentColor" />}
              <span>{isCurrentPlaying ? 'Tạm dừng' : 'Phát'}</span>
            </button>

            <button
              className="btn-secondary"
              onClick={handleShufflePlay}
              disabled={playlistTracks.length === 0}
            >
              <Shuffle size={16} strokeWidth={1.5} />
              <span>Trộn bài</span>
            </button>

            <button
              className="btn-secondary"
              onClick={() => setActiveView('search')}
              title="Thêm bài hát"
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Thêm bài</span>
            </button>

            {!playlist.isSystem && (
              <button
                className="btn-danger"
                onClick={() => {
                  if (window.confirm(`Bạn có chắc muốn xóa playlist "${playlist.name}"?`)) {
                    deletePlaylist(playlist.id);
                  }
                }}
                title="Xóa danh sách này"
                aria-label="Xóa danh sách này"
              >
                <Trash2 size={16} strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Song List */}
      <div className="apple-tracklist-section">
        <div className="apple-tracklist-header">
          <span className="col-idx">#</span>
          <span className="col-title">Bài hát</span>
          <span className="col-dur"><Clock size={14} strokeWidth={1.5} /></span>
          <span className="col-act"></span>
        </div>

        <div className="apple-tracklist-rows">
          {visibleTracks.map((track, idx) => (
            <TrackItem
              key={track.id}
              track={track}
              index={idx}
              playlistId={playlist.id}
              trackList={playlistTracks}
            />
          ))}
        </div>

        {hasMore && (
          <div ref={loadMoreRef} className="apple-load-more-wrap">
            <button
              className="btn-secondary"
              onClick={() => setVisibleCount((prev) => prev + PLAYLIST_PAGE_SIZE)}
            >
              Hiển thị thêm ({remainingCount} bài còn lại)
            </button>
          </div>
        )}

        {playlistTracks.length === 0 && (
          <div className="apple-empty-box">
            <Music2 size={36} strokeWidth={1.5} color="var(--text-muted)" />
            <h3>Danh sách chưa có bài hát</h3>
            <p>Tìm kiếm trên YouTube hoặc dán liên kết video để thêm bài vào danh sách này.</p>
            <div className="apple-empty-actions">
              <button className="btn-primary" onClick={() => setActiveView('search')}>
                <Search size={16} strokeWidth={1.5} />
                <span>Tìm kiếm</span>
              </button>
              <button className="btn-secondary" onClick={onOpenPasteModal}>
                <span>Dán link</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
