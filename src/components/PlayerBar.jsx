import React from 'react';
import { useAudio, useAudioProgress } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { getCompactThumbnail } from '../utils/thumbnails';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  Maximize2,
  Activity
} from 'lucide-react';

function DockScrubber({ seek, formatTime }) {
  const { currentTime, duration } = useAudioProgress();
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="dock-scrub-row slider-box">
      <span className="dock-time">{formatTime(currentTime)}</span>
      <div className="dock-slider-wrap">
        <input
          type="range"
          aria-label="Vị trí phát"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={(e) => seek(Number(e.target.value))}
          className="apple-slider"
          style={{
            background: `linear-gradient(to right, var(--accent) ${progressPercent}%, rgba(237,237,237,0.14) ${progressPercent}%)`
          }}
        />
      </div>
      <span className="dock-time">{formatTime(duration)}</span>
    </div>
  );
}

export default function PlayerBar() {
  const {
    currentTrack,
    isPlaying,
    volume,
    isMuted,
    isShuffle,
    repeatMode,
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

  if (!currentTrack) {
    return (
      <div className="apple-floating-dock-wrapper">
        <div className="apple-dock-capsule empty-dock">
          <span>Chọn một bài hát để phát</span>
        </div>
      </div>
    );
  }

  const isLiked = likedTrackIds.has(currentTrack.id);

  return (
    <div className="apple-floating-dock-wrapper">
      <div className="apple-dock-capsule">
        {/* Left: Artwork & Metadata */}
        <div className="dock-left">
          <div
            className="dock-thumb-squircle"
            onClick={() => setIsFullscreenOpen(true)}
            title="Mở toàn màn hình"
          >
            <img
              src={getCompactThumbnail(currentTrack.thumbnail) || '/favicon.svg'}
              alt={currentTrack.title}
              className="dock-thumb-img"
              decoding="async"
            />
          </div>
          <div className="dock-meta">
            <div className="dock-title" title={currentTrack.title}>
              {currentTrack.title}
            </div>
            <div className="dock-artist" title={currentTrack.artist}>
              {currentTrack.artist}
            </div>
          </div>
          <button
            className={`dock-btn-heart ${isLiked ? 'liked' : ''}`}
            onClick={() => toggleLikeTrack(currentTrack)}
            title={isLiked ? 'Bỏ thích' : 'Yêu thích'}
            aria-label={isLiked ? 'Bỏ thích' : 'Yêu thích'}
          >
            <Heart size={16} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Center: Playback Controls & Scrub Bar */}
        <div className="dock-center">
          <div className="dock-controls-row">
            <button
              className={`dock-icon-btn ${isShuffle ? 'active-coral' : ''}`}
              onClick={toggleShuffle}
              title={isShuffle ? 'Tắt ngẫu nhiên' : 'Bật ngẫu nhiên'}
              aria-label="Phát ngẫu nhiên"
            >
              <Shuffle size={16} strokeWidth={1.5} />
            </button>

            <button
              className="dock-icon-btn"
              onClick={playPrevious}
              title="Bài trước"
              aria-label="Bài trước"
            >
              <SkipBack size={18} strokeWidth={1.5} />
            </button>

            <button
              className="dock-play-pause-btn"
              onClick={togglePlay}
              title={isPlaying ? 'Tạm dừng' : 'Phát'}
              aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              {isPlaying ? <Pause size={16} strokeWidth={1.5} fill="currentColor" /> : <Play size={16} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 1 }} />}
            </button>

            <button
              className="dock-icon-btn"
              onClick={playNext}
              title="Bài tiếp theo"
              aria-label="Bài tiếp theo"
            >
              <SkipForward size={18} strokeWidth={1.5} />
            </button>

            <button
              className={`dock-icon-btn ${repeatMode !== 'off' ? 'active-coral' : ''}`}
              onClick={toggleRepeat}
              title={repeatMode === 'one' ? 'Lặp lại 1 bài' : repeatMode === 'all' ? 'Lặp lại tất cả' : 'Không lặp lại'}
              aria-label="Lặp lại"
            >
              {repeatMode === 'one' ? <Repeat1 size={16} strokeWidth={1.5} /> : <Repeat size={16} strokeWidth={1.5} />}
            </button>
          </div>

          <DockScrubber seek={seek} formatTime={formatTime} />
        </div>

        {/* Right: Visualizer, Volume & Fullscreen */}
        <div className="dock-right">
          <button
            className={`dock-icon-btn ${isVisualizerActive ? 'active-coral' : ''}`}
            onClick={() => setIsVisualizerActive(!isVisualizerActive)}
            title="Bật hoặc tắt sóng nhạc"
            aria-label="Sóng nhạc"
          >
            <Activity size={16} strokeWidth={1.5} />
          </button>

          <div className="dock-volume slider-box">
            <button
              className="dock-icon-btn"
              onClick={toggleMute}
              title={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
              aria-label={isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
            >
              {isMuted || volume === 0 ? <VolumeX size={16} strokeWidth={1.5} /> : <Volume2 size={16} strokeWidth={1.5} />}
            </button>
            <div className="dock-vol-slider-wrap">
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
                  background: `linear-gradient(to right, var(--text-primary) ${(isMuted ? 0 : volume) * 100}%, rgba(237,237,237,0.14) ${(isMuted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>

          <button
            className="dock-icon-btn"
            onClick={() => setIsFullscreenOpen(true)}
            title="Mở toàn màn hình"
            aria-label="Mở toàn màn hình"
          >
            <Maximize2 size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
