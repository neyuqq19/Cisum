import React from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import TrackItem from '../components/TrackItem';
import { Play, Pause, Shuffle, Heart, Trash2, Plus, Clock, Music2, Search } from 'lucide-react';

export default function PlaylistView({ playlistId, onOpenPasteModal }) {
  const { playlists, allTracks, deletePlaylist, setActiveView } = useLibrary();
  const { currentTrack, isPlaying, playTrack, togglePlay, setShuffleMode } = useAudio();

  const playlist = playlists.find(p => p.id === playlistId);
  if (!playlist) {
    return (
      <div className="apple-empty-state">
        <h2>Không tìm thấy danh sách phát</h2>
        <button className="btn-apple-primary" onClick={() => setActiveView('home')}>Về trang chủ</button>
      </div>
    );
  }

  const playlistTracks = (playlist.trackIds || [])
    .map(id => allTracks.find(t => t.id === id))
    .filter(Boolean);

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
      {/* Apple Music Hero Layout */}
      <div className="apple-hero-container">
        <div className="apple-hero-art-box">
          {isLikedPlaylist ? (
            <div className="apple-liked-hero-cover">
              <Heart size={68} fill="#ffffff" color="#ffffff" />
            </div>
          ) : (
            <img 
              src={playlist.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80'} 
              alt={playlist.name} 
              className="apple-hero-art-img"
            />
          )}
        </div>

        <div className="apple-hero-details">
          <span className="apple-playlist-badge">DANH SÁCH PHÁT</span>
          <h1 className="apple-hero-title">{playlist.name}</h1>
          <p className="apple-hero-desc">{playlist.description}</p>
          <div className="apple-hero-meta">
            <span className="apple-meta-creator">Cisum Tuyển chọn</span>
            <span className="meta-bullet">•</span>
            <span>{playlistTracks.length} bài hát</span>
          </div>

          {/* Apple Music Pill Buttons */}
          <div className="apple-hero-buttons">
            <button 
              className="btn-apple-primary"
              onClick={handlePlayAll}
              disabled={playlistTracks.length === 0}
            >
              {isCurrentPlaying ? <Pause size={16} fill="#ffffff" /> : <Play size={16} fill="#ffffff" />}
              <span>{isCurrentPlaying ? 'Tạm dừng' : 'Phát'}</span>
            </button>

            <button 
              className="btn-apple-glass"
              onClick={handleShufflePlay}
              disabled={playlistTracks.length === 0}
            >
              <Shuffle size={16} />
              <span>Trộn bài</span>
            </button>

            <button 
              className="btn-apple-glass"
              onClick={() => setActiveView('search')}
              title="Thêm bài hát"
            >
              <Plus size={16} />
              <span>Thêm bài hát</span>
            </button>

            {!playlist.isSystem && (
              <button 
                className="btn-apple-glass danger"
                onClick={() => {
                  if (window.confirm(`Bạn có chắc muốn xóa playlist "${playlist.name}"?`)) {
                    deletePlaylist(playlist.id);
                  }
                }}
                title="Xóa danh sách này"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Song List */}
      <div className="apple-tracklist-section">
        <div className="apple-tracklist-header">
          <span className="col-idx">#</span>
          <span className="col-title">BÀI HÁT</span>
          <span className="col-dur"><Clock size={14} /></span>
          <span className="col-act"></span>
        </div>

        <div className="apple-tracklist-rows">
          {playlistTracks.map((track, idx) => (
            <TrackItem 
              key={track.id} 
              track={track} 
              index={idx}
              playlistId={playlist.id}
              trackList={playlistTracks}
            />
          ))}
        </div>

        {/* Empty State */}
        {playlistTracks.length === 0 && (
          <div className="apple-empty-box">
            <Music2 size={48} color="rgba(255,255,255,0.3)" />
            <h3>Danh sách này chưa có bài hát nào</h3>
            <p>Tìm kiếm bản nhạc yêu thích trên YouTube hoặc dán link video để thêm vào đây ngay!</p>
            <div className="apple-empty-actions">
              <button className="btn-apple-primary" onClick={() => setActiveView('search')}>
                <Search size={16} />
                <span>Tìm kiếm trên YouTube</span>
              </button>
              <button className="btn-apple-glass" onClick={onOpenPasteModal}>
                <span>Dán link YouTube</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
