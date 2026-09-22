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
      {/* Squircle Thumbnail */}
      <img 
        src={currentTrack.thumbnail || '/favicon.svg'} 
        alt={currentTrack.title} 
        className="mini-squircle-thumb"
      />

      {/* Track Info */}
      <div className="mini-text-wrap">
        <div className="mini-song-name">{currentTrack.title}</div>
        <div className="mini-artist-name">{currentTrack.artist}</div>
      </div>

      {/* Heart */}
      <button 
        className="mini-action-btn"
        onClick={(e) => {
          e.stopPropagation();
          toggleLikeTrack(currentTrack);
        }}
      >
        <Heart size={20} fill={isLiked ? '#FA2D48' : 'none'} color={isLiked ? '#FA2D48' : 'rgba(255,255,255,0.7)'} />
      </button>

      {/* Play / Pause */}
      <button 
        className="mini-action-btn play-circle-btn"
        onClick={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        title={isPlaying ? 'Tạm dừng' : 'Phát'}
      >
        {isPlaying ? <Pause size={18} fill="#ffffff" /> : <Play size={18} fill="#ffffff" style={{ marginLeft: 2 }} />}
      </button>

      {/* Next Track */}
      <button 
        className="mini-action-btn"
        onClick={(e) => {
          e.stopPropagation();
          playNext();
        }}
        title="Bài tiếp theo"
      >
        <SkipForward size={20} fill="currentColor" />
      </button>

      {/* Bottom Progress Bar */}
      <div 
        className="mini-apple-progress-bar" 
        style={{ width: `${progressPercent}%` }}
      />
    </div>
  );
}
