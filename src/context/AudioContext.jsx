import React, { createContext, useContext, useState, useEffect, useRef } from 'react';

const AudioContext = createContext(null);

export function AudioProvider({ children }) {
  const [player, setPlayer] = useState(null);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  
  // Trạng thái phát nhạc
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);

  // Chế độ phát & Hàng đợi (Queue)
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  // Trạng thái giao diện
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [isVisualizerActive, setIsVisualizerActive] = useState(false);

  const progressIntervalRef = useRef(null);
  const silentAudioRef = useRef(null);

  // 1. Tải và khởi tạo YouTube IFrame API
  useEffect(() => {
    // Nếu script đã tồn tại thì không thêm lại
    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

      window.onYouTubeIframeAPIReady = () => {
        initYouTubePlayer();
      };
    } else if (window.YT && window.YT.Player) {
      initYouTubePlayer();
    }

    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, []);

  const initYouTubePlayer = () => {
    try {
      const ytPlayer = new window.YT.Player('yt-player-container', {
        height: '140',
        width: '240',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1, // Bắt buộc để phát trên iOS không bị nhảy toàn màn hình video mặc định của Safari
          rel: 0
        },
        events: {
          onReady: () => {
            setPlayer(ytPlayer);
            setIsPlayerReady(true);
            ytPlayer.setVolume(80);
          },
          onStateChange: (event) => {
            // YT.PlayerState: ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3
            if (event.data === window.YT.PlayerState.PLAYING) {
              setIsPlaying(true);
              silentAudioRef.current?.play().catch(() => {});
            } else if (event.data === window.YT.PlayerState.PAUSED) {
              // Nếu bị tạm dừng do người dùng khóa màn hình hoặc chuyển tab
              if (document.visibilityState === 'hidden') {
                // Không tắt silent audio để giữ nguyên Audio Session trên Lock Screen của iOS
                try {
                  ytPlayer.playVideo();
                } catch (e) {}
              } else {
                setIsPlaying(false);
                silentAudioRef.current?.pause();
              }
            } else if (event.data === window.YT.PlayerState.ENDED) {
              handleTrackEnded();
            }
          }
        }
      });
    } catch (e) {
      console.warn('Khởi tạo YT Player hoãn lại...', e);
    }
  };

  // Giữ luồng âm thanh chạy liên tục khi chuyển app hoặc khóa màn hình
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (isPlaying) {
          silentAudioRef.current?.play().catch(() => {});
          setTimeout(() => {
            if (player && player.playVideo) {
              try { player.playVideo(); } catch (e) {}
            }
          }, 150);
        }
      } else {
        if (isPlaying && player && player.getPlayerState && player.getPlayerState() !== 1) {
          try { player.playVideo(); } catch (e) {}
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isPlaying, player]);

  // 2. Định kỳ cập nhật tiến trình phát nhạc & đồng bộ Lock Screen Scrubber
  useEffect(() => {
    if (isPlaying && player && player.getCurrentTime) {
      if (silentAudioRef.current && silentAudioRef.current.paused) {
        silentAudioRef.current.play().catch(() => {});
      }

      progressIntervalRef.current = setInterval(() => {
        try {
          const curr = player.getCurrentTime() || 0;
          const dur = player.getDuration() || 0;
          setCurrentTime(curr);
          if (dur > 0 && dur !== duration) {
            setDuration(dur);
          }

          // Cập nhật vị trí thanh tiến trình trên Lock Screen iOS
          if ('mediaSession' in navigator && dur > 0) {
            try {
              navigator.mediaSession.setPositionState({
                duration: dur,
                playbackRate: 1,
                position: Math.min(curr, dur)
              });
            } catch (posErr) {}
          }
        } catch (e) {
          // ignore transient errors
        }
      }, 500);
    } else {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    }

    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, [isPlaying, player, duration]);

  // Đồng bộ trạng thái Play / Pause với Media Session
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
    if (isPlaying) {
      silentAudioRef.current?.play().catch(() => {});
    } else {
      silentAudioRef.current?.pause();
    }
  }, [isPlaying]);

  // 3. Đồng bộ Media Session API (iOS Lock Screen, Control Center, AirPods)
  useEffect(() => {
    if (!currentTrack) return;

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'Cisum Music',
        album: 'Cisum Liquid Glass Player',
        artwork: [
          { src: currentTrack.thumbnail || '/favicon.svg', sizes: '512x512', type: 'image/jpeg' },
          { src: '/apple-touch-icon.png', sizes: '512x512', type: 'image/png' }
        ]
      });

      navigator.mediaSession.setActionHandler('play', () => {
        if (player && player.playVideo) {
          player.playVideo();
          setIsPlaying(true);
        }
        silentAudioRef.current?.play().catch(() => {});
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        if (player && player.pauseVideo) {
          player.pauseVideo();
          setIsPlaying(false);
        }
        silentAudioRef.current?.pause();
      });

      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) {
          seek(details.seekTime);
        }
      });
    }
  }, [currentTrack, player]);

  // Khi một bài hát kết thúc
  const handleTrackEnded = () => {
    if (repeatMode === 'one') {
      if (player && player.seekTo) {
        player.seekTo(0, true);
        player.playVideo();
      }
    } else {
      playNext();
    }
  };

  // Phát một bài hát cụ thể (hỗ trợ tự động match YouTube nếu là bài hát nhập từ Spotify)
  const playTrack = async (track, trackList = null) => {
    if (!track) return;
    
    let activeTrack = { ...track };

    // Nếu bài hát là từ Spotify và chưa có YouTube video ID, tự động tìm kiếm trên YouTube
    if (activeTrack.isSpotify && (!activeTrack.youtubeId || activeTrack.id.startsWith('sp-'))) {
      try {
        const query = activeTrack.query || `${activeTrack.title} ${activeTrack.artist}`;
        const matchRes = await fetch(`/api/match-youtube?q=${encodeURIComponent(query)}`);
        if (matchRes.ok) {
          const ytData = await matchRes.json();
          activeTrack.youtubeId = ytData.id;
          activeTrack.id = ytData.id; // Chuyển sang YouTube ID để player tải
          if (ytData.thumbnail) activeTrack.thumbnail = ytData.thumbnail;
          if (ytData.duration) activeTrack.duration = ytData.duration;
        }
      } catch (err) {
        console.warn('Không thể match YouTube tự động:', err);
      }
    }

    let newQueue = queue;
    let newIdx = currentIndex;

    if (trackList && trackList.length > 0) {
      newQueue = [...trackList];
      newIdx = newQueue.findIndex(t => t.title === activeTrack.title);
      if (newIdx >= 0) newQueue[newIdx] = activeTrack;
      setQueue(newQueue);
      setCurrentIndex(newIdx >= 0 ? newIdx : 0);
    } else if (!queue.some(t => t.id === activeTrack.id)) {
      newQueue = [...queue, activeTrack];
      newIdx = newQueue.length - 1;
      setQueue(newQueue);
      setCurrentIndex(newIdx);
    } else {
      newIdx = queue.findIndex(t => t.id === activeTrack.id);
      setCurrentIndex(newIdx);
    }

    setCurrentTrack(activeTrack);
    setCurrentTime(0);
    setDuration(activeTrack.duration || 0);

    if (player && player.loadVideoById) {
      player.loadVideoById(activeTrack.id);
      player.playVideo();
      setIsPlaying(true);
    }
  };

  // Tạm dừng / Phát tiếp
  const togglePlay = () => {
    if (!player || !currentTrack) return;
    if (isPlaying) {
      player.pauseVideo();
      setIsPlaying(false);
    } else {
      player.playVideo();
      setIsPlaying(true);
    }
  };

  // Chuyển bài kế tiếp
  const playNext = () => {
    if (queue.length === 0) return;

    let nextIdx = currentIndex + 1;
    if (isShuffle) {
      nextIdx = Math.floor(Math.random() * queue.length);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') {
        nextIdx = 0;
      } else {
        setIsPlaying(false);
        return;
      }
    }

    const nextTrack = queue[nextIdx];
    if (nextTrack) {
      setCurrentIndex(nextIdx);
      playTrack(nextTrack);
    }
  };

  // Chuyển về bài trước đó
  const playPrevious = () => {
    if (currentTime > 4) {
      // Nếu đã phát quá 4 giây, tua lại từ đầu
      seek(0);
      return;
    }

    if (queue.length === 0) return;
    let prevIdx = currentIndex - 1;
    if (prevIdx < 0) {
      prevIdx = queue.length - 1;
    }

    const prevTrack = queue[prevIdx];
    if (prevTrack) {
      setCurrentIndex(prevIdx);
      playTrack(prevTrack);
    }
  };

  // Tua đến vị trí cụ thể
  const seek = (timeInSeconds) => {
    if (player && player.seekTo) {
      player.seekTo(timeInSeconds, true);
      setCurrentTime(timeInSeconds);
    }
  };

  // Đổi âm lượng (0.0 đến 1.0)
  const setVolume = (newVol) => {
    const val = Math.max(0, Math.min(1, newVol));
    setVolumeState(val);
    if (player && player.setVolume) {
      player.setVolume(val * 100);
    }
    if (val === 0) {
      setIsMuted(true);
    } else {
      setIsMuted(false);
    }
  };

  // Tắt / Bật tiếng
  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      if (player && player.unMute) {
        player.unMute();
        player.setVolume(volume * 100);
      }
    } else {
      setIsMuted(true);
      if (player && player.mute) {
        player.mute();
      }
    }
  };

  // Bật / Tắt Shuffle
  const toggleShuffle = () => {
    setIsShuffle(prev => !prev);
  };

  // Đổi chế độ lặp lại: off -> all -> one -> off
  const toggleRepeat = () => {
    setRepeatMode(prev => {
      if (prev === 'off') return 'all';
      if (prev === 'all') return 'one';
      return 'off';
    });
  };

  // Format giây thành mm:ss
  const formatTime = (secs) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <AudioContext.Provider value={{
      currentTrack,
      isPlaying,
      currentTime,
      duration,
      volume,
      isMuted,
      queue,
      currentIndex,
      isShuffle,
      repeatMode,
      isFullscreenOpen,
      isVisualizerActive,
      setIsFullscreenOpen,
      setIsVisualizerActive,
      playTrack,
      togglePlay,
      playNext,
      playPrevious,
      seek,
      setVolume,
      toggleMute,
      toggleShuffle,
      toggleRepeat,
      formatTime,
      setQueue
    }}>
      {children}

      {/* iOS Background Audio Session Anchor */}
      <audio 
        ref={silentAudioRef} 
        src="/silence.wav" 
        loop 
        playsInline 
        preload="auto" 
        style={{ display: 'none' }} 
      />

      {/* YouTube Iframe Player Container */}
      <div 
        id="yt-player-wrapper" 
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: '240px',
          height: '140px',
          opacity: 0.001,
          pointerEvents: 'none',
          zIndex: -9999,
          overflow: 'hidden'
        }}
      >
        <div id="yt-player-container"></div>
      </div>
    </AudioContext.Provider>
  );
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used within AudioProvider');
  return ctx;
}
