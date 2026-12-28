import React from 'react';
import { useAudio, useAudioProgress } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { getCompactThumbnail } from '../utils/thumbnails';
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

function FullscreenScrubber({ seek, formatTime }) {
  const { currentTime, duration } = useAudioProgress();
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="apple-fs-scrub-col">
      <div className="slider-box">
        <input
          type="range"
          aria-label="Vị trí phát"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={(e) => seek(Number(e.target.value))}
          className="apple-slider"
          style={{
            background: `linear-gradient(to right, var(--accent) ${progressPercent}%, rgba(237,237,237,0.18) ${progressPercent}%)`
          }}
        />
      </div>
      <div className="apple-fs-time-row">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}

export default function FullscreenPlayer() {
  const {
    currentTrack,
    isPlaying,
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
  const ambientSrc = getCompactThumbnail(currentTrack.thumbnail) || '/favicon.svg';

  return (
    <div className={`apple-fullscreen-modal ${isFullscreenOpen ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Đang phát">
      {/* Static Subtle Ambient Wash from Compact Cover */}
      <div
        className="apple-ambient-aurora"
        style={{ backgroundImage: `url(${ambientSrc})` }}
      />
      <div className="apple-aurora-overlay" />

      <div className="apple-fullscreen-inner">
        {/* Topbar */}
        <div className="apple-fs-topbar">
          <button
            className="apple-fs-icon-btn"
            onClick={() => setIsFullscreenOpen(false)}
            title="Thu nhỏ"
            aria-label="Thu nhỏ"
          >
            <ChevronDown size={24} strokeWidth={1.5} />
          </button>

          <div className="apple-fs-meta">
            <span className="apple-fs-caption">Đang phát</span>
            <span className="apple-fs-source">Cisum</span>
          </div>

          <button
            className={`apple-fs-icon-btn ${isVisualizerActive ? 'active-coral' : ''}`}
            onClick={() => setIsVisualizerActive(!isVisualizerActive)}
            title="Sóng nhạc"
            aria-label="Bật hoặc tắt sóng nhạc"
          >
            <Activity size={18} strokeWidth={1.5} />
          </button>
        </div>

        {/* Artwork */}
        <div className="apple-fs-art-container">
          <div className="apple-fs-squircle-art">
            <img
              src={currentTrack.thumbnail || '/favicon.svg'}
              alt={currentTrack.title}
              className="apple-fs-img"
            />
          </div>

          {isVisualizerActive && isPlaying && (
            <div className="apple-fs-visualizer-capsule" aria-hidden="true">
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

        {/* Song Info */}
        <div className="apple-fs-info-row">
          <div className="apple-fs-titles">
            <h1 className="apple-fs-song-title">{currentTrack.title}</h1>
            <h2 className="apple-fs-artist-title">{currentTrack.artist}</h2>
          </div>
          <button
            className="apple-fs-heart-btn"
            aria-label={isLiked ? 'Bỏ thích' : 'Yêu thích'}
            aria-pressed={isLiked}
            onClick={() => toggleLikeTrack(currentTrack)}
          >
            <Heart
              size={20}
              strokeWidth={1.5}
              fill={isLiked ? 'var(--accent)' : 'none'}
              color={isLiked ? 'var(--accent)' : 'var(--text-secondary)'}
            />
          </button>
        </div>

        {/* Scrub Slider */}
        <FullscreenScrubber seek={seek} formatTime={formatTime} />

        {/* Controls */}
        <div className="apple-fs-controls-wrap">
          <button
            className={`apple-fs-btn-secondary ${isShuffle ? 'active-coral' : ''}`}
            onClick={toggleShuffle}
            aria-label="Phát ngẫu nhiên"
            aria-pressed={isShuffle}
          >
            <Shuffle size={18} strokeWidth={1.5} />
          </button>

          <button
            className="apple-fs-btn-step"
            onClick={playPrevious}
            aria-label="Bài trước"
          >
            <SkipBack size={26} strokeWidth={1.5} />
          </button>

          <button
            className="apple-fs-play-circle"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
          >
            {isPlaying ? <Pause size={24} strokeWidth={1.5} fill="currentColor" /> : <Play size={24} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 2 }} />}
          </button>

          <button
            className="apple-fs-btn-step"
            onClick={playNext}
            aria-label="Bài tiếp theo"
          >
            <SkipForward size={26} strokeWidth={1.5} />
          </button>

          <button
            className={`apple-fs-btn-secondary ${repeatMode !== 'off' ? 'active-coral' : ''}`}
            onClick={toggleRepeat}
            aria-label={repeatMode === 'one' ? 'Lặp lại một bài' : repeatMode === 'all' ? 'Lặp lại tất cả' : 'Không lặp lại'}
          >
            {repeatMode === 'one' ? <Repeat1 size={18} strokeWidth={1.5} /> : <Repeat size={18} strokeWidth={1.5} />}
          </button>
        </div>

        {/* Volume */}
        <div className="apple-fs-volume-box">
          <button
            className="apple-fs-vol-btn"
            onClick={toggleMute}
            aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
          >
            {isMuted || volume === 0 ? <VolumeX size={18} strokeWidth={1.5} /> : <Volume2 size={18} strokeWidth={1.5} />}
          </button>
          <div className="apple-fs-vol-slider-wrap slider-box">
            <input
              type="range"
              aria-label="Âm lượng"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="apple-slider"
              style={{
                background: `linear-gradient(to right, var(--text-primary) ${(isMuted ? 0 : volume) * 100}%, rgba(237,237,237,0.18) ${(isMuted ? 0 : volume) * 100}%)`
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
