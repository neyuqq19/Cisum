import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { CisumNative, apiUrl, isNativeIOS, extractNativeAudioCandidates, clearCachedAudioUrl } from '../services/nativeAudio';

const AudioContext = createContext(null);
const AudioProgressContext = createContext({ currentTime: 0, duration: 0 });

// Thuật toán xáo bài Fisher-Yates chuẩn (Uniform random distribution)
const shuffleIndices = (arr) => {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

// Sinh một bộ bài shuffle mới gồm các index chưa phát (tránh lặp bài)
const buildShuffleDeck = (queueLength, excludeIdx = -1, avoidFirstIdx = -1) => {
  if (queueLength <= 0) return [];
  const indices = [];
  for (let i = 0; i < queueLength; i++) {
    if (i !== excludeIdx) {
      indices.push(i);
    }
  }
  if (indices.length <= 1) return indices;

  const shuffled = shuffleIndices(indices);
  // Tránh để bài đầu tiên của vòng lặp mới trùng với bài vừa phát xong của vòng trước
  if (avoidFirstIdx !== -1 && shuffled.length > 1 && shuffled[0] === avoidFirstIdx) {
    const swapTarget = Math.floor(Math.random() * (shuffled.length - 1)) + 1;
    [shuffled[0], shuffled[swapTarget]] = [shuffled[swapTarget], shuffled[0]];
  }
  return shuffled;
};

export function AudioProvider({ children }) {
  // Refs cho audio element và YouTube player (fallback)
  const audioRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [useNativeAudio, setUseNativeAudioState] = useState(true); // Ưu tiên native audio
  const [isYouTubeFallbackMounted, setIsYouTubeFallbackMounted] = useState(() => !isNativeIOS());

  // Trạng thái phát nhạc
  const [currentTrack, setCurrentTrackState] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const durationRef = useRef(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);

  // Chế độ phát & Hàng đợi (Queue)
  const [queue, setQueueState] = useState([]);
  const [currentIndex, setCurrentIndexState] = useState(-1);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  // Trạng thái giao diện
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [isVisualizerActive, setIsVisualizerActive] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  const progressIntervalRef = useRef(null);
  const isHandlingTrackEndRef = useRef(false);
  const errorTimerRef = useRef(null);
  const currentTimeRef = useRef(0);

  const showPlaybackError = useCallback((msg) => {
    setPlaybackError(msg || 'Không thể phát bài hát này.');
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setPlaybackError('');
    }, 6000);
  }, []);

  // Shuffle Deck & History Stack: giải quyết triệt để vấn đề lặp bài
  const shuffleQueueRef = useRef([]); // Mảng index các bài còn lại chưa phát trong chu kỳ hiện tại
  const historyStackRef = useRef([]); // Ngăn xếp lưu lịch sử index các bài đã phát (cho nút Previous)

  // Quản lý trạng thái chạy ngầm & phân biệt người dùng chủ động Pause hay do hệ thống
  const isPlayingRef = useRef(isPlaying);
  const isUserPausedRef = useRef(false);
  const streamProxyDisabledUntilRef = useRef(0);
  const pendingYoutubeVideoIdRef = useRef(null);
  const isTryingNativeCandidatesRef = useRef(false);

  // Refs luôn được cập nhật để tránh Stale Closure trong các Event Listener
  const queueRef = useRef(queue);
  const currentIndexRef = useRef(currentIndex);
  const currentTrackRef = useRef(currentTrack);
  const isShuffleRef = useRef(isShuffle);
  const repeatModeRef = useRef(repeatMode);
  const useNativeAudioRef = useRef(useNativeAudio);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  // Đồng bộ hóa State sang Ref ngay lập tức
  const setQueue = useCallback((newQ) => {
    queueRef.current = newQ;
    setQueueState(newQ);
  }, []);

  const setCurrentIndex = (newIdx) => {
    currentIndexRef.current = newIdx;
    setCurrentIndexState(newIdx);
  };

  const setCurrentTrack = (track) => {
    currentTrackRef.current = track;
    setCurrentTrackState(track);
  };

  const setUseNativeAudio = (val) => {
    useNativeAudioRef.current = val;
    setUseNativeAudioState(val);
  };

  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  useEffect(() => { isShuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { repeatModeRef.current = repeatMode; }, [repeatMode]);
  useEffect(() => { useNativeAudioRef.current = useNativeAudio; }, [useNativeAudio]);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  // Forward refs cho các hàm điều khiển để tránh stale closures
  const playNextRef = useRef(null);
  const playPreviousRef = useRef(null);
  const togglePlayRef = useRef(null);
  const seekRef = useRef(null);
  const handleTrackEndedRef = useRef(null);

  // === iOS AudioSession API - Đăng ký playback session ===
  useEffect(() => {
    if (navigator.audioSession) {
      navigator.audioSession.type = 'playback';
    }
  }, []);

  const playWithYouTubeFallback = useCallback((videoId) => {
    if (!videoId) {
      isHandlingTrackEndRef.current = false;
      return;
    }
    setUseNativeAudio(false);
    if (ytPlayerRef.current && ytPlayerRef.current.loadVideoById) {
      pendingYoutubeVideoIdRef.current = null;
      try {
        ytPlayerRef.current.loadVideoById(videoId);
        ytPlayerRef.current.playVideo();
        setIsPlaying(true);
      } catch (ytErr) {
        console.error('YouTube fallback play failed:', ytErr);
      }
    } else {
      pendingYoutubeVideoIdRef.current = videoId;
      setIsYouTubeFallbackMounted(true);
    }
    isHandlingTrackEndRef.current = false;
  }, []);

  // === 1. Khởi tạo Native Audio Element (chỉ trên Web/Electron; iOS native dùng AVPlayer) ===
  useEffect(() => {
    if (isNativeIOS()) {
      setIsPlayerReady(true);
      return;
    }

    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 0.8;
    
    // iOS-specific attributes
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    
    audioRef.current = audio;

    // Audio event listeners
    audio.addEventListener('playing', () => {
      streamProxyDisabledUntilRef.current = 0;
      setIsPlaying(true);
      isHandlingTrackEndRef.current = false;
    });

    audio.addEventListener('pause', () => {
      // Chỉ set pause nếu không đang trong quá trình chuyển bài
      if (!isHandlingTrackEndRef.current) {
        // Nếu hệ điều hành/trình duyệt tự pause ngầm khi thu nhỏ mà người dùng không bấm Pause
        if (document.visibilityState === 'hidden' && !isUserPausedRef.current && isPlayingRef.current) {
          audio.play().catch(() => {});
        } else {
          setIsPlaying(false);
        }
      }
    });

    audio.addEventListener('ended', () => {
      handleTrackEndedRef.current?.();
    });

    audio.addEventListener('loadedmetadata', () => {
      if (audio.duration && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    });

    audio.addEventListener('error', (e) => {
      if (!audio.getAttribute('src')) return;
      if (isTryingNativeCandidatesRef.current) return;
      console.warn('Native audio error, falling back to YouTube IFrame:', e);
      const track = currentTrackRef.current;
      if (isNativeIOS()) {
        if (track) clearCachedAudioUrl(track.youtubeId || track.id);
      } else {
        streamProxyDisabledUntilRef.current = Date.now() + 5 * 60 * 1000;
      }
      if (track) {
        const videoId = track.youtubeId || track.id;
        playWithYouTubeFallback(videoId);
      } else {
        isHandlingTrackEndRef.current = false;
      }
    });

    setIsPlayerReady(true);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeAttribute('src');
    };
  }, []);

  // === 2. Khởi tạo YouTube IFrame Player (Lazy trên iOS native, chỉ load khi fallback) ===
  useEffect(() => {
    if (!isYouTubeFallbackMounted) {
      return () => {
        if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      };
    }

    if (!window.YT) {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScriptTag = document.getElementsByTagName('script')[0];
        if (firstScriptTag?.parentNode) {
          firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
        } else {
          document.head.appendChild(tag);
        }
      }

      window.onYouTubeIframeAPIReady = () => {
        initYouTubePlayer();
      };
    } else if (window.YT && window.YT.Player) {
      initYouTubePlayer();
    }

    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, [isYouTubeFallbackMounted]);

  const initYouTubePlayer = () => {
    try {
      if (ytPlayerRef.current) return;

      const ytPlayer = new window.YT.Player('yt-player-container', {
        height: '140',
        width: '240',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0
        },
        events: {
          onReady: () => {
            ytPlayerRef.current = ytPlayer;
            ytPlayer.setVolume((volumeRef.current || 0.8) * 100);
            if (pendingYoutubeVideoIdRef.current) {
              const pendingId = pendingYoutubeVideoIdRef.current;
              pendingYoutubeVideoIdRef.current = null;
              try {
                ytPlayer.loadVideoById(pendingId);
                ytPlayer.playVideo();
                setIsPlaying(true);
              } catch (err) {
                console.error('YouTube pending fallback play failed:', err);
              }
            }
          },
          onStateChange: (event) => {
            // Chỉ xử lý khi đang dùng YouTube mode (Fallback)
            if (!useNativeAudioRef.current) {
              if (event.data === window.YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                isHandlingTrackEndRef.current = false;
              } else if (event.data === window.YT.PlayerState.PAUSED) {
                // Tự động duy trì phát nhạc ngầm nếu YouTube tự dừng khi ẩn cửa sổ/thu nhỏ
                if (document.visibilityState === 'hidden' && !isUserPausedRef.current && isPlayingRef.current) {
                  try {
                    ytPlayer.playVideo();
                  } catch (e) {}
                } else if (!isHandlingTrackEndRef.current) {
                  setIsPlaying(false);
                }
              } else if (event.data === window.YT.PlayerState.ENDED) {
                handleTrackEndedRef.current?.();
              }
            }
          }
        }
      });
    } catch (e) {
      console.warn('Khởi tạo YT Player hoãn lại...', e);
    }
  };

  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);

  // === Native iOS AVPlayer Events (Lock Screen, AirPods, timeupdate, ended) ===
  useEffect(() => {
    if (!isNativeIOS()) return;

    const handles = [];
    let cancelled = false;

    const register = (eventName, cb) => {
      CisumNative.addListener(eventName, cb)
        .then((handle) => {
          if (cancelled) {
            handle?.remove?.();
          } else {
            handles.push(handle);
          }
        })
        .catch(() => {});
    };

    register('timeupdate', (data) => {
      if (typeof data?.currentTime === 'number' && isFinite(data.currentTime)) {
        setCurrentTime(data.currentTime);
        currentTimeRef.current = data.currentTime;
      }
      if (
        typeof data?.duration === 'number' &&
        isFinite(data.duration) &&
        data.duration > 0 &&
        Math.abs(data.duration - durationRef.current) > 0.5
      ) {
        durationRef.current = data.duration;
        setDuration(data.duration);
      }
      if (
        typeof data?.isPlaying === 'boolean' &&
        !isHandlingTrackEndRef.current &&
        data.isPlaying !== isPlayingRef.current
      ) {
        isPlayingRef.current = data.isPlaying;
        setIsPlaying(data.isPlaying);
      }
    });

    register('ended', () => {
      handleTrackEndedRef.current?.();
    });

    register('remoteCommand', (data) => {
      const action = data?.action;
      if (action === 'play') {
        isUserPausedRef.current = false;
        setIsPlaying(true);
      } else if (action === 'pause') {
        isUserPausedRef.current = true;
        setIsPlaying(false);
      } else if (action === 'toggle') {
        togglePlayRef.current?.();
      } else if (action === 'next') {
        playNextRef.current?.();
      } else if (action === 'previous') {
        playPreviousRef.current?.();
      } else if (action === 'seek' && typeof data?.time === 'number') {
        setCurrentTime(data.time);
        currentTimeRef.current = data.time;
      }
    });

    return () => {
      cancelled = true;
      handles.forEach((h) => h?.remove?.());
    };
  }, []);

  // === 3. Cập nhật tiến trình & Lock Screen ===
  useEffect(() => {
    if (isNativeIOS() && useNativeAudioRef.current) {
      return;
    }
    if (isPlaying) {
      progressIntervalRef.current = setInterval(() => {
        try {
          let curr, dur;

          if (useNativeAudioRef.current && audioRef.current) {
            // Kiểm tra an toàn: nếu audio đã kết thúc mà event 'ended' bị trình duyệt bỏ sót
            if (audioRef.current.ended && !isHandlingTrackEndRef.current) {
              handleTrackEndedRef.current?.();
              return;
            }

            curr = audioRef.current.currentTime || 0;
            dur = audioRef.current.duration || 0;
          } else if (ytPlayerRef.current && ytPlayerRef.current.getCurrentTime) {
            try {
              curr = ytPlayerRef.current.getCurrentTime() || 0;
              dur = ytPlayerRef.current.getDuration() || 0;
            } catch (e) {
              return;
            }
          } else {
            return;
          }

          setCurrentTime(curr);
          if (dur > 0 && isFinite(dur) && dur !== duration) {
            setDuration(dur);
          }

          // Cập nhật Lock Screen scrubber
          if ('mediaSession' in navigator && dur > 0 && isFinite(dur)) {
            try {
              navigator.mediaSession.setPositionState({
                duration: dur,
                playbackRate: 1,
                position: Math.min(curr, dur)
              });
            } catch (posErr) {}
          }
        } catch (e) {}
      }, 500);
    } else {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    }

    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, [isPlaying, duration]);

  // Đồng bộ playbackState với Media Session (bỏ qua trên iOS native vì Swift đã quản lý)
  useEffect(() => {
    if (isNativeIOS() && useNativeAudioRef.current) return;
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }, [isPlaying]);

  // === Tự động duy trì phát nhạc ngầm khi thu nhỏ cửa sổ / chuyển app trên Desktop & Mobile ===
  useEffect(() => {
    const handleVisibility = () => {
      if (isNativeIOS() && useNativeAudioRef.current) return;
      if (document.visibilityState === 'hidden') {
        // Cửa sổ bị thu nhỏ hoặc chuyển tab ngầm
        if (isPlayingRef.current && !isUserPausedRef.current) {
          if (useNativeAudioRef.current && audioRef.current && audioRef.current.paused) {
            audioRef.current.play().catch(() => {});
          } else if (!useNativeAudioRef.current && ytPlayerRef.current?.playVideo) {
            try { ytPlayerRef.current.playVideo(); } catch (e) {}
          }
        }
      } else {
        // Cửa sổ được mở lại
        if (isPlayingRef.current && !isUserPausedRef.current) {
          if (useNativeAudioRef.current && audioRef.current && audioRef.current.paused) {
            audioRef.current.play().catch(() => {});
          } else if (!useNativeAudioRef.current && ytPlayerRef.current?.getPlayerState) {
            try {
              if (ytPlayerRef.current.getPlayerState() !== 1) {
                ytPlayerRef.current.playVideo();
              }
            } catch (e) {}
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // === 4. Media Session API (bỏ qua trên iOS native khi dùng Swift AVPlayer) ===
  useEffect(() => {
    if (!currentTrack) return;
    if (isNativeIOS() && useNativeAudioRef.current) return;

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist || 'Cisum Music',
        album: 'Cisum',
        artwork: [
          { src: currentTrack.thumbnail || '/favicon.svg', sizes: '512x512', type: 'image/jpeg' },
          { src: '/apple-touch-icon.png', sizes: '512x512', type: 'image/png' }
        ]
      });

      navigator.mediaSession.setActionHandler('play', () => {
        togglePlayRef.current?.();
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        togglePlayRef.current?.();
      });

      navigator.mediaSession.setActionHandler('previoustrack', () => {
        playPreviousRef.current?.();
      });

      navigator.mediaSession.setActionHandler('nexttrack', () => {
        playNextRef.current?.();
      });

      // Gỡ bỏ hoàn toàn action tua 10s/15s để iOS Lock Screen & Android notification bắt buộc hiển thị nút Previous / Next track
      try {
        navigator.mediaSession.setActionHandler('seekforward', null);
      } catch (e) {}
      try {
        navigator.mediaSession.setActionHandler('seekbackward', null);
      } catch (e) {}

      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) {
          seekRef.current?.(details.seekTime);
        }
      });
    }
  }, [currentTrack]);

  // === 5. Phát bài hát - Ưu tiên Native Audio, fallback YouTube ===
  const playTrack = useCallback(async (track, trackList = null, specificIndex = null, keepShuffleDeck = false) => {
    if (!track) return;
    
    isUserPausedRef.current = false;
    isHandlingTrackEndRef.current = true;
    let activeTrack = { ...track };

    // Nếu là bài Spotify, tìm YouTube match nếu chưa có youtubeId
    if (activeTrack.isSpotify && (!activeTrack.youtubeId || (typeof activeTrack.id === 'string' && activeTrack.id.startsWith('sp-')))) {
      if (!activeTrack.youtubeId) {
        try {
          const query = activeTrack.query || `${activeTrack.title} ${activeTrack.artist}`;
          const matchRes = await fetch(apiUrl(`/api/match-youtube?q=${encodeURIComponent(query)}`));
          if (matchRes.ok) {
            const ytData = await matchRes.json();
            activeTrack.youtubeId = ytData.id;
            // Không ghi đè activeTrack.id để giữ ID gốc của playlist và thư viện
            if (ytData.thumbnail && !activeTrack.thumbnail) activeTrack.thumbnail = ytData.thumbnail;
            if (ytData.duration && !activeTrack.duration) activeTrack.duration = ytData.duration;
          }
        } catch (err) {
          console.warn('Không thể match YouTube tự động:', err);
        }
      }
    }

    // Cập nhật queue & currentIndex một cách an toàn
    let newQueue;
    let newIdx;

    if (specificIndex !== null && specificIndex !== undefined) {
      newQueue = trackList && trackList.length > 0 ? [...trackList] : [...(queueRef.current || [])];
      newIdx = specificIndex;
      if (newIdx >= 0 && newIdx < newQueue.length) {
        newQueue[newIdx] = { ...newQueue[newIdx], ...activeTrack };
      }
    } else if (trackList && trackList.length > 0) {
      newQueue = [...trackList];
      newIdx = newQueue.findIndex(t => t.id === activeTrack.id || (t.title === activeTrack.title && t.artist === activeTrack.artist));
      if (newIdx >= 0) {
        newQueue[newIdx] = { ...newQueue[newIdx], ...activeTrack };
      } else {
        newIdx = 0;
      }
    } else {
      const currQ = queueRef.current || [];
      const foundIdx = currQ.findIndex(t => t.id === activeTrack.id || (t.title === activeTrack.title && t.artist === activeTrack.artist));
      if (foundIdx >= 0) {
        newQueue = [...currQ];
        newQueue[foundIdx] = { ...newQueue[foundIdx], ...activeTrack };
        newIdx = foundIdx;
      } else {
        newQueue = [...currQ, activeTrack];
        newIdx = newQueue.length - 1;
      }
    }

    setQueue(newQueue);
    setCurrentIndex(newIdx);
    setCurrentTrack(activeTrack);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    const nextDur = activeTrack.duration || 0;
    durationRef.current = nextDur;
    setDuration(nextDur);

    // Đồng bộ Shuffle Deck & History nếu đây là bài do người dùng chủ động chọn
    if (!keepShuffleDeck) {
      if (isShuffleRef.current) {
        historyStackRef.current = [];
        shuffleQueueRef.current = buildShuffleDeck(newQueue.length, newIdx);
      } else {
        historyStackRef.current = [];
        shuffleQueueRef.current = [];
      }
    }

    // Dừng player trước khi phát bài mới
    setPlaybackError('');
    if (isNativeIOS()) {
      CisumNative.stop().catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) {
      try { ytPlayerRef.current.pauseVideo(); } catch(e) {}
    }

    const videoId = activeTrack.youtubeId || activeTrack.id;

    // Trên iOS app (Capacitor): dùng native Swift AVPlayer + pure audio-only HLS (.m3u8) từ VISIONOS
    // Phát nền thật khi tắt màn hình, AirPods & Lock Screen hoạt động mượt như app gốc
    if (isNativeIOS()) {
      const tryNativeSwiftCandidates = async (urls) => {
        let lastErr = '';
        for (const candidateUrl of urls) {
          try {
            const res = await CisumNative.playAudio({
              url: candidateUrl,
              title: activeTrack.title || 'Cisum',
              artist: activeTrack.artist || '',
              artworkUrl: activeTrack.thumbnail || '',
              duration: activeTrack.duration || 0
            });
            setUseNativeAudio(true);
            setIsPlaying(true);
            setPlaybackError('');
            if (typeof res?.duration === 'number' && isFinite(res.duration) && res.duration > 0) {
              durationRef.current = res.duration;
              setDuration(res.duration);
            }
            CisumNative.setVolume({ volume: isMutedRef.current ? 0 : (volumeRef.current ?? 0.8) }).catch(() => {});
            isHandlingTrackEndRef.current = false;
            return { ok: true };
          } catch (err) {
            if (err?.code === 'ABORTED') return { aborted: true };
            lastErr = err?.message || String(err);
            console.warn('Native AVPlayer candidate failed, trying next:', lastErr);
          }
        }
        return { ok: false, error: lastErr };
      };

      isTryingNativeCandidatesRef.current = true;
      try {
        let extracted = await extractNativeAudioCandidates(videoId);
        let lastError = extracted.error || '';
        if (extracted.urls.length > 0) {
          const first = await tryNativeSwiftCandidates(extracted.urls);
          if (first.ok || first.aborted) return;
          lastError = first.error || lastError;
        }

        // Retry once with refreshed visitorData & stream URLs
        extracted = await extractNativeAudioCandidates(videoId, { forceRefresh: true });
        if (extracted.urls.length > 0) {
          const retry = await tryNativeSwiftCandidates(extracted.urls);
          if (retry.ok || retry.aborted) return;
          lastError = retry.error || lastError;
        } else if (extracted.error) {
          lastError = extracted.error;
        }

        if (!videoId) {
          showPlaybackError(`Không phát được bài này: ${lastError || 'Không tìm thấy nguồn âm thanh.'}`);
        }
      } catch (iosErr) {
        if (iosErr?.code === 'ABORTED' || iosErr?.name === 'AbortError') return;
        const msg = iosErr?.message || String(iosErr);
        console.warn('Native iOS AVPlayer error:', msg);
        if (!videoId) {
          showPlaybackError(`Không phát được bài này: ${msg}`);
        }
      } finally {
        isTryingNativeCandidatesRef.current = false;
      }

      if (videoId) {
        playWithYouTubeFallback(videoId);
      } else {
        setIsPlaying(false);
        isHandlingTrackEndRef.current = false;
      }
      return;
    }

    // Web / Electron: Fallback ngay sang YouTube IFrame nếu /api/stream đang trong thời gian cooldown
    if (Date.now() < streamProxyDisabledUntilRef.current) {
      playWithYouTubeFallback(videoId);
      return;
    }

    // Thử native audio trước (cho background play trên iOS PWA / Electron)
    try {
      const streamUrl = apiUrl(`/api/stream?id=${videoId}`);
      const audio = audioRef.current;
      if (audio) {
        audio.src = streamUrl;
        setUseNativeAudio(true);
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          await playPromise;
        }
        setIsPlaying(true);
        isHandlingTrackEndRef.current = false;
        return;
      }
    } catch (nativeErr) {
      if (nativeErr?.name === 'AbortError') {
        return;
      }
      console.warn('Native audio play error, falling back to YouTube IFrame:', nativeErr?.message || nativeErr);
      streamProxyDisabledUntilRef.current = Date.now() + 5 * 60 * 1000;
    }

    playWithYouTubeFallback(videoId);
  }, [playWithYouTubeFallback, showPlaybackError, setQueue]);

  // Chuyển bài kế tiếp
  const playNext = useCallback(() => {
    isUserPausedRef.current = false;
    const currentQueue = queueRef.current;
    const currentIdx = currentIndexRef.current;
    const currentRepeat = repeatModeRef.current;
    const currentShuffle = isShuffleRef.current;

    if (!currentQueue || currentQueue.length === 0) {
      isHandlingTrackEndRef.current = false;
      return;
    }

    let nextIdx = -1;

    if (currentShuffle) {
      if (currentQueue.length <= 1) {
        if (currentRepeat === 'all') {
          nextIdx = 0;
        } else {
          setIsPlaying(false);
          isHandlingTrackEndRef.current = false;
          if (audioRef.current) audioRef.current.pause();
          if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) {
            try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
          }
          return;
        }
      } else {
        // Lưu index bài hiện tại vào stack lịch sử để có thể lùi bài bằng nút Previous
        if (currentIdx >= 0) {
          historyStackRef.current.push(currentIdx);
        }

        // Nếu deck shuffle đã phát hết toàn bộ bài trong danh sách
        if (shuffleQueueRef.current.length === 0) {
          if (currentRepeat === 'all') {
            // Khởi tạo lượt xáo mới cho chu kỳ tiếp theo, đảm bảo bài đầu không trùng bài vừa kết thúc
            shuffleQueueRef.current = buildShuffleDeck(currentQueue.length, currentIdx, currentIdx);
          } else {
            // Đã phát hết danh sách và không bật lặp lại -> dừng phát
            setIsPlaying(false);
            isHandlingTrackEndRef.current = false;
            if (audioRef.current) audioRef.current.pause();
            if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) {
              try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
            }
            return;
          }
        }

        nextIdx = shuffleQueueRef.current.shift();
      }
    } else {
      nextIdx = currentIdx + 1;
      if (nextIdx >= currentQueue.length) {
        if (currentRepeat === 'all') {
          nextIdx = 0;
        } else {
          // Hết danh sách phát và không bật lặp lại
          setIsPlaying(false);
          isHandlingTrackEndRef.current = false;
          if (audioRef.current) audioRef.current.pause();
          if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) {
            try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
          }
          return;
        }
      }
    }

    const nextTrack = currentQueue[nextIdx];
    if (nextTrack) {
      playTrack(nextTrack, currentQueue, nextIdx, true);
    } else {
      isHandlingTrackEndRef.current = false;
    }
  }, []);

  // Chuyển về bài trước đó
  const playPrevious = useCallback(() => {
    isUserPausedRef.current = false;
    const currentAudio = audioRef.current;
    const currentYt = ytPlayerRef.current;
    const isNative = useNativeAudioRef.current;

    let currentSec = 0;
    if (isNativeIOS() && isNative) {
      currentSec = currentTimeRef.current || 0;
    } else if (isNative && currentAudio) {
      currentSec = currentAudio.currentTime || 0;
    } else if (currentYt && currentYt.getCurrentTime) {
      try { currentSec = currentYt.getCurrentTime() || 0; } catch (e) {}
    }

    // Nếu bài đang phát quá 3s thì tua lại về đầu bài
    if (currentSec > 3) {
      seek(0);
      return;
    }

    const currentQueue = queueRef.current;
    const currentIdx = currentIndexRef.current;
    const currentShuffle = isShuffleRef.current;

    if (!currentQueue || currentQueue.length === 0) return;

    let prevIdx = -1;

    if (currentShuffle && historyStackRef.current.length > 0) {
      // Lấy bài vừa nghe từ stack lịch sử shuffle
      prevIdx = historyStackRef.current.pop();
      // Đưa bài hiện tại lại đầu deck shuffle để nếu bấm Next sẽ quay lại bài này
      if (currentIdx >= 0) {
        shuffleQueueRef.current.unshift(currentIdx);
      }
    } else {
      prevIdx = currentIdx - 1;
      if (prevIdx < 0) {
        prevIdx = currentQueue.length - 1;
      }
    }

    const prevTrack = currentQueue[prevIdx];
    if (prevTrack) {
      playTrack(prevTrack, currentQueue, prevIdx, true);
    }
  }, []);

  // Xử lý khi hết bài
  const handleTrackEnded = useCallback(() => {
    if (isHandlingTrackEndRef.current) return;
    isHandlingTrackEndRef.current = true;

    const currentRepeat = repeatModeRef.current;
    if (currentRepeat === 'one') {
      const isNative = useNativeAudioRef.current;
      if (isNativeIOS() && isNative) {
        CisumNative.seek({ time: 0 })
          .then(() => CisumNative.resume())
          .finally(() => {
            isHandlingTrackEndRef.current = false;
          });
      } else if (isNative && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().then(() => {
          isHandlingTrackEndRef.current = false;
        }).catch(() => {
          isHandlingTrackEndRef.current = false;
        });
      } else if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
        try {
          ytPlayerRef.current.seekTo(0, true);
          ytPlayerRef.current.playVideo();
        } catch (e) {}
        isHandlingTrackEndRef.current = false;
      } else {
        isHandlingTrackEndRef.current = false;
      }
    } else {
      playNext();
    }
  }, [playNext]);

  // Cập nhật forward refs
  useEffect(() => { playNextRef.current = playNext; }, [playNext]);
  useEffect(() => { playPreviousRef.current = playPrevious; }, [playPrevious]);
  useEffect(() => { handleTrackEndedRef.current = handleTrackEnded; }, [handleTrackEnded]);

  // Tạm dừng / Phát tiếp
  const togglePlay = useCallback(() => {
    if (!currentTrackRef.current) return;

    if (isPlayingRef.current) {
      isUserPausedRef.current = true; // Người dùng chủ động bấm tạm dừng
      if (isNativeIOS() && useNativeAudioRef.current) {
        CisumNative.pause().catch(() => {});
      } else if (useNativeAudioRef.current && audioRef.current) {
        audioRef.current.pause();
      } else if (ytPlayerRef.current && ytPlayerRef.current.pauseVideo) {
        try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
      }
      isPlayingRef.current = false;
      setIsPlaying(false);
    } else {
      isUserPausedRef.current = false; // Người dùng chủ động bấm tiếp tục
      if (isNativeIOS() && useNativeAudioRef.current) {
        CisumNative.resume().catch(() => {});
      } else if (useNativeAudioRef.current && audioRef.current) {
        audioRef.current.play().catch(() => {});
      } else if (ytPlayerRef.current && ytPlayerRef.current.playVideo) {
        try { ytPlayerRef.current.playVideo(); } catch (e) {}
      }
      isPlayingRef.current = true;
      setIsPlaying(true);
    }
  }, []);
  useEffect(() => { togglePlayRef.current = togglePlay; }, [togglePlay]);

  // Tua đến vị trí cụ thể
  const seek = useCallback((timeInSeconds) => {
    if (isNativeIOS() && useNativeAudioRef.current) {
      CisumNative.seek({ time: timeInSeconds }).catch(() => {});
      setCurrentTime(timeInSeconds);
      currentTimeRef.current = timeInSeconds;
    } else if (useNativeAudioRef.current && audioRef.current) {
      audioRef.current.currentTime = timeInSeconds;
      setCurrentTime(timeInSeconds);
    } else if (ytPlayerRef.current && ytPlayerRef.current.seekTo) {
      try {
        ytPlayerRef.current.seekTo(timeInSeconds, true);
        setCurrentTime(timeInSeconds);
      } catch (e) {}
    }
  }, []);
  useEffect(() => { seekRef.current = seek; }, [seek]);

  // === Electron Desktop Integration (Khay hệ thống & Phím tắt Media toàn hệ thống) ===
  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.onMediaControl) {
      const cleanup = window.electronAPI.onMediaControl((action) => {
        if (action === 'toggle-play') {
          togglePlayRef.current?.();
        } else if (action === 'next') {
          playNextRef.current?.();
        } else if (action === 'prev') {
          playPreviousRef.current?.();
        }
      });
      return cleanup;
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.sendPlaybackState) {
      window.electronAPI.sendPlaybackState({
        isPlaying,
        title: currentTrack?.title || '',
        artist: currentTrack?.artist || ''
      });
    }
  }, [isPlaying, currentTrack]);

  // Đổi âm lượng (0.0 đến 1.0)
  const setVolume = useCallback((newVol) => {
    const val = Math.max(0, Math.min(1, newVol));
    setVolumeState(val);
    volumeRef.current = val;

    if (isNativeIOS()) {
      CisumNative.setVolume({ volume: val }).catch(() => {});
    }
    if (audioRef.current) {
      audioRef.current.volume = val;
    }
    if (ytPlayerRef.current && ytPlayerRef.current.setVolume) {
      try {
        ytPlayerRef.current.setVolume(val * 100);
      } catch (e) {}
    }

    if (val === 0) {
      setIsMuted(true);
      isMutedRef.current = true;
    } else {
      setIsMuted(false);
      isMutedRef.current = false;
    }
  }, []);

  // Tắt / Bật tiếng
  const toggleMute = useCallback(() => {
    if (isMutedRef.current) {
      setIsMuted(false);
      isMutedRef.current = false;
      if (isNativeIOS()) CisumNative.setVolume({ volume: volumeRef.current ?? 0.8 }).catch(() => {});
      if (audioRef.current) audioRef.current.muted = false;
      if (ytPlayerRef.current && ytPlayerRef.current.unMute) {
        try {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume((volumeRef.current || 0.8) * 100);
        } catch (e) {}
      }
    } else {
      setIsMuted(true);
      isMutedRef.current = true;
      if (isNativeIOS()) CisumNative.setVolume({ volume: 0 }).catch(() => {});
      if (audioRef.current) audioRef.current.muted = true;
      if (ytPlayerRef.current && ytPlayerRef.current.mute) {
        try {
          ytPlayerRef.current.mute();
        } catch (e) {}
      }
    }
  }, []);

  // Bật / Tắt Shuffle thông minh
  const setShuffleMode = useCallback((enabled) => {
    setIsShuffle(enabled);
    isShuffleRef.current = enabled;
    if (enabled) {
      const q = queueRef.current || [];
      const idx = currentIndexRef.current;
      historyStackRef.current = [];
      shuffleQueueRef.current = buildShuffleDeck(q.length, idx);
    } else {
      historyStackRef.current = [];
      shuffleQueueRef.current = [];
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffle(prev => {
      const next = !prev;
      isShuffleRef.current = next;
      if (next) {
        const q = queueRef.current || [];
        const idx = currentIndexRef.current;
        historyStackRef.current = [];
        shuffleQueueRef.current = buildShuffleDeck(q.length, idx);
      } else {
        historyStackRef.current = [];
        shuffleQueueRef.current = [];
      }
      return next;
    });
  }, []);

  // Đổi chế độ lặp lại: off -> all -> one -> off
  const toggleRepeat = useCallback(() => {
    setRepeatMode(prev => {
      let next = 'off';
      if (prev === 'off') next = 'all';
      else if (prev === 'all') next = 'one';
      else next = 'off';
      repeatModeRef.current = next;
      return next;
    });
  }, []);

  // Format giây thành mm:ss
  const formatTime = useCallback((secs) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }, []);

  const progressValue = useMemo(
    () => ({ currentTime, duration }),
    [currentTime, duration]
  );

  const controlValue = useMemo(() => ({
    currentTrack,
    isPlaying,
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
    setShuffleMode,
    setIsShuffle: setShuffleMode,
    toggleRepeat,
    formatTime,
    setQueue,
    playbackError
  }), [
    currentTrack,
    isPlaying,
    volume,
    isMuted,
    queue,
    currentIndex,
    isShuffle,
    repeatMode,
    isFullscreenOpen,
    isVisualizerActive,
    playTrack,
    togglePlay,
    playNext,
    playPrevious,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    setShuffleMode,
    toggleRepeat,
    formatTime,
    setQueue,
    playbackError
  ]);

  return (
    <AudioContext.Provider value={controlValue}>
      <AudioProgressContext.Provider value={progressValue}>
        {children}

        {playbackError && (
          <div
            role="alert"
            onClick={() => setPlaybackError('')}
            style={{
              position: 'fixed',
              top: 'calc(16px + env(safe-area-inset-top, 0px))',
              left: '16px',
              right: '16px',
              maxWidth: '480px',
              margin: '0 auto',
              padding: '10px 14px',
              backgroundColor: '#19191b',
              border: '1px solid rgba(229, 72, 77, 0.45)',
              borderRadius: '10px',
              color: '#f3a1a4',
              fontSize: '13px',
              lineHeight: 1.4,
              zIndex: 500,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              cursor: 'pointer'
            }}
          >
            {playbackError}
          </div>
        )}

        {/* YouTube Iframe Player Container (Lazy trên iOS native, chỉ mount khi cần fallback) */}
        {isYouTubeFallbackMounted && (
          <div 
            id="yt-player-wrapper" 
            style={{
              position: 'fixed',
              bottom: '-140px',
              right: '-240px',
              width: '240px',
              height: '140px',
              opacity: 0.99,
              pointerEvents: 'none',
              zIndex: 1,
              clipPath: 'polygon(0 0, 0 0, 0 0, 0 0)',
              overflow: 'hidden'
            }}
          >
            <div id="yt-player-container"></div>
          </div>
        )}
      </AudioProgressContext.Provider>
    </AudioContext.Provider>
  );
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used within AudioProvider');
  return ctx;
}

export function useAudioProgress() {
  return useContext(AudioProgressContext);
}
