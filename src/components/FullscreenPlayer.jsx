import React from 'react';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { 
  ChevronDown, 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  Shuffle, 
  Repeat, 
  Repeat1, 
  Heart, 
  Activity, 
  Volume2, 
  VolumeX 
} from 'lucide-react';

export default function FullscreenPlayer() {
  const { 
    currentTrack, 
    isPlaying, 
    currentTime, 
    duration, 
    volume, 
    isMuted, 
    isShuffle, 
    repeatMode,
    isFullscreenOpen, 
    isVisualizerActive,
    setIsVisualizerActive,
    setIsFullscreenOpen, 
    togglePlay, 
    playNext, 
    playPrevious, 
    seek, 
    setVolume, 
    toggleMute, 
    toggleShuffle, 
    toggleRepeat, 
    formatTime 
  } = useAudio();

  const { likedTrackIds, toggleLikeTrack } = useLibrary();

  if (!isFullscreenOpen || !currentTrack) return null;

  const isLiked = likedTrackIds.has(currentTrack.id);
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className={`apple-fullscreen-modal ${isFullscreenOpen ? 'open' : ''}`}>
      {/* Living Dynamic Liquid Ambient Aurora */}
      <div 
        className="apple-ambient-aurora" 
        style={{ backgroundImage: `url(${currentTrack.thumbnail || '/favicon.svg'})` }}
      />
      <div className="apple-aurora-overlay" />

      <div className="apple-fullscreen-inner">
        {/* Top Drag Handle & Controls */}
        <div className="apple-fs-topbar">
          <button 
            className="apple-fs-icon-btn"
            onClick={() => setIsFullscreenOpen(false)}
            title="Thu nhỏ"
          >
            <ChevronDown size={28} />
          </button>
          
          <div className="apple-fs-meta">
            <span className="apple-fs-caption">CISUM MUSIC</span>
            <span className="apple-fs-source">Đang phát trực tiếp</span>
          </div>

          <button 
            className={`apple-fs-icon-btn ${isVisualizerActive ? 'active-coral' : ''}`}
            onClick={() => setIsVisualizerActive(!isVisualizerActive)}
            title="Sóng nhạc Visualizer"
          >
            <Activity size={22} />
          </button>
        </div>

        {/* Large 3D Squircle Album Artwork */}
        <div className="apple-fs-art-container">
          <div className={`apple-fs-squircle-art ${isPlaying ? 'playing-breathe' : ''}`}>
            <img 
              src={currentTrack.thumbnail || '/favicon.svg'} 
              alt={currentTrack.title} 
              className="apple-fs-img"
            />
          </div>

          {/* Sóng nhạc Equalizer thanh lịch */}
          {isVisualizerActive && isPlaying && (
            <div className="apple-fs-visualizer-capsule">
              <span className="wave-bar w1" />
              <span className="wave-bar w2" />
              <span className="wave-bar w3" />
              <span className="wave-bar w4" />
              <span className="wave-bar w5" />
              <span className="wave-bar w6" />
              <span className="wave-bar w7" />
              <span className="wave-bar w8" />
            </div>
          )}
        </div>

        {/* Song Info Row */}
        <div className="apple-fs-info-row">
          <div className="apple-fs-titles">
            <h1 className="apple-fs-song-title">{currentTrack.title}</h1>
            <h2 className="apple-fs-artist-title">{currentTrack.artist}</h2>
          </div>
          <button 
            className="apple-fs-heart-btn"
            onClick={() => toggleLikeTrack(currentTrack)}
          >
            <Heart size={26} fill={isLiked ? '#FA2D48' : 'none'} color={isLiked ? '#FA2D48' : '#ffffff'} />
          </button>
        </div>

        {/* Scrub Slider */}
        <div className="apple-fs-scrub-col">
          <div className="slider-box">
            <input 
              type="range" 
              min="0" 
              max={duration || 100} 
              value={currentTime} 
              onChange={(e) => seek(Number(e.target.value))}
              className="apple-slider apple-fs-slider"
              style={{
                background: `linear-gradient(to right, #FA2D48 ${progressPercent}%, rgba(255,255,255,0.25) ${progressPercent}%)`
              }}
            />
          </div>
          <div className="apple-fs-time-row">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Main Playback Buttons */}
        <div className="apple-fs-controls-wrap">
          <button 
            className={`apple-fs-btn-secondary ${isShuffle ? 'active-coral' : ''}`}
            onClick={toggleShuffle}
          >
            <Shuffle size={22} />
          </button>

          <button 
            className="apple-fs-btn-step"
            onClick={playPrevious}
          >
            <SkipBack size={34} fill="currentColor" />
          </button>

          <button 
            className="apple-fs-play-circle"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause size={34} fill="#ffffff" /> : <Play size={34} fill="#ffffff" style={{ marginLeft: 3 }} />}
          </button>

          <button 
            className="apple-fs-btn-step"
            onClick={playNext}
          >
            <SkipForward size={34} fill="currentColor" />
          </button>

          <button 
            className={`apple-fs-btn-secondary ${repeatMode !== 'off' ? 'active-coral' : ''}`}
            onClick={toggleRepeat}
          >
            {repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
          </button>
        </div>

        {/* Volume Slider Bar */}
        <div className="apple-fs-volume-box">
          <button 
            className="apple-fs-vol-btn"
            onClick={toggleMute}
          >
            {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="apple-fs-vol-slider-wrap slider-box">
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.01" 
              value={isMuted ? 0 : volume} 
              onChange={(e) => setVolume(Number(e.target.value))}
              className="apple-slider"
              style={{
                background: `linear-gradient(to right, #FA2D48 ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.25) ${(isMuted ? 0 : volume) * 100}%)`
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
