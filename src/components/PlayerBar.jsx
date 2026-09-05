import React from 'react';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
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

export default function PlayerBar() {
  const { 
    currentTrack, 
    isPlaying, 
    currentTime, 
    duration, 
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
          <span>Chọn một bản nhạc để bắt đầu trải nghiệm Cisum</span>
        </div>
      </div>
    );
  }

  const isLiked = likedTrackIds.has(currentTrack.id);
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="apple-floating-dock-wrapper">
      <div className="apple-dock-capsule">
        {/* 1. Bên Trái: Squircle Album Art & Metadata */}
        <div className="dock-left">
          <div 
            className="dock-thumb-squircle"
            onClick={() => setIsFullscreenOpen(true)}
            title="Mở toàn màn hình"
          >
            <img 
              src={currentTrack.thumbnail || '/favicon.svg'} 
              alt={currentTrack.title} 
              className="dock-thumb-img"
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
          >
            <Heart size={17} fill={isLiked ? '#FA2D48' : 'none'} color={isLiked ? '#FA2D48' : 'rgba(255,255,255,0.6)'} />
          </button>
        </div>

        {/* 2. Ở Giữa: Điều khiển Apple Music & Scrub Slider */}
        <div className="dock-center">
          <div className="dock-controls-row">
            <button 
              className={`dock-icon-btn ${isShuffle ? 'active-coral' : ''}`}
              onClick={toggleShuffle}
              title={isShuffle ? 'Tắt ngẫu nhiên' : 'Bật ngẫu nhiên'}
            >
              <Shuffle size={16} />
            </button>

            <button 
              className="dock-icon-btn"
              onClick={playPrevious}
              title="Bài trước"
            >
              <SkipBack size={19} />
            </button>

            <button 
              className="dock-play-pause-btn"
              onClick={togglePlay}
              title={isPlaying ? 'Tạm dừng' : 'Phát'}
            >
              {isPlaying ? <Pause size={18} fill="#ffffff" /> : <Play size={18} fill="#ffffff" style={{ marginLeft: 2 }} />}
            </button>

            <button 
              className="dock-icon-btn"
              onClick={playNext}
              title="Bài tiếp theo"
            >
              <SkipForward size={19} />
            </button>

            <button 
              className={`dock-icon-btn ${repeatMode !== 'off' ? 'active-coral' : ''}`}
              onClick={toggleRepeat}
              title={repeatMode === 'one' ? 'Lặp lại 1 bài' : repeatMode === 'all' ? 'Lặp lại tất cả' : 'Không lặp lại'}
            >
              {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>

          {/* Scrub bar */}
          <div className="dock-scrub-row slider-box">
            <span className="dock-time">{formatTime(currentTime)}</span>
            <div className="dock-slider-wrap">
              <input 
                type="range" 
                min="0" 
                max={duration || 100} 
                value={currentTime} 
                onChange={(e) => seek(Number(e.target.value))}
                className="apple-slider"
                style={{
                  background: `linear-gradient(to right, #FA2D48 ${progressPercent}%, rgba(255,255,255,0.18) ${progressPercent}%)`
                }}
              />
            </div>
            <span className="dock-time">{formatTime(duration)}</span>
          </div>
        </div>

        {/* 3. Bên Phải: Visualizer, Âm lượng & Phóng to */}
        <div className="dock-right">
          <button 
            className={`dock-icon-btn ${isVisualizerActive ? 'active-coral' : ''}`}
            onClick={() => setIsVisualizerActive(!isVisualizerActive)}
            title="Bật/Tắt sóng nhạc"
          >
            <Activity size={17} />
          </button>

          <div className="dock-volume slider-box">
            <button 
              className="dock-icon-btn"
              onClick={toggleMute}
              title={isMuted ? 'Bật âm lượng' : 'Tắt tiếng'}
            >
              {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <div className="dock-vol-slider-wrap">
              <input 
                type="range" 
                min="0" 
                max="1" 
                step="0.01" 
                value={isMuted ? 0 : volume} 
                onChange={(e) => setVolume(Number(e.target.value))}
                className="apple-slider"
                style={{
                  background: `linear-gradient(to right, #ffffff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.18) ${(isMuted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>

          <button 
            className="dock-icon-btn"
            onClick={() => setIsFullscreenOpen(true)}
            title="Mở toàn màn hình"
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
