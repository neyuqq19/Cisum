import React from 'react';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { Play, Pause, Heart, SkipForward } from 'lucide-react';

export default function MiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    playNext,
    setIsFullscreenOpen
  } = useAudio();

  const { likedTrackIds, toggleLikeTrack } = useLibrary();

  if (!currentTrack) return null;

  const isLiked = likedTrackIds.has(currentTrack.id);
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className="apple-mini-player"
      onClick={() => setIsFullscreenOpen(true)}
    >
      <img
        src={currentTrack.thumbnail || '/favicon.svg'}
        alt={currentTrack.title}
        className="mini-squircle-thumb"
      />

      <div className="mini-text-wrap">
        <div className="mini-song-name">{currentTrack.title}</div>
        <div className="mini-artist-name">{currentTrack.artist}</div>
      </div>

      <button
        className="mini-action-btn"
        aria-label={isLiked ? 'Bỏ thích' : 'Yêu thích'}
        onClick={(e) => {
          e.stopPropagation();
          toggleLikeTrack(currentTrack);
        }}
      >
        <Heart
          size={18}
          strokeWidth={1.5}
          fill={isLiked ? 'var(--accent)' : 'none'}
          color={isLiked ? 'var(--accent)' : 'var(--text-secondary)'}
        />
      </button>

      <button
        className="mini-action-btn"
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        title={isPlaying ? 'Tạm dừng' : 'Phát'}
        aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
      >
        <span className="play-circle-btn">
          {isPlaying ? <Pause size={16} strokeWidth={1.5} fill="currentColor" /> : <Play size={16} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 1 }} />}
        </span>
      </button>

      <button
        className="mini-action-btn"
        onClick={(e) => {
          e.stopPropagation();
          playNext();
        }}
        title="Bài tiếp theo"
        aria-label="Bài tiếp theo"
      >
        <SkipForward size={18} strokeWidth={1.5} />
      </button>

      <div
        className="mini-apple-progress-bar"
        style={{ width: `${progressPercent}%` }}
      />
    </div>
  );
}
