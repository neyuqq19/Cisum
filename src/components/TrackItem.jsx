import React, { useState, useEffect, useRef, memo } from 'react';
import { useAudio } from '../context/AudioContext';
import { useLibrary } from '../context/LibraryContext';
import { getCompactThumbnail } from '../utils/thumbnails';
import { Play, Pause, Heart, MoreHorizontal, Plus, Trash2, Check } from 'lucide-react';

function TrackItem({ track, index, playlistId = null, trackList = null }) {
  const { currentTrack, isPlaying, playTrack, togglePlay } = useAudio();
  const { likedTrackIds, toggleLikeTrack, playlists, addTrackToPlaylist, removeTrackFromPlaylist } = useLibrary();
  const [showMenu, setShowMenu] = useState(false);
  const [addedToast, setAddedToast] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!showMenu) return;

    const handlePointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowMenu(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowMenu(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showMenu]);

  if (!track) return null;

  const isCurrent = currentTrack?.id === track.id;
  const isLiked = likedTrackIds.has(track.id);

  const handleRowClick = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, trackList);
    }
  };

  const handleAddToPl = (plId, plName) => {
    addTrackToPlaylist(plId, track);
    setShowMenu(false);
    setAddedToast(plName);
    setTimeout(() => setAddedToast(null), 2500);
  };

  const handleRemoveFromPl = (e) => {
    e.stopPropagation();
    if (playlistId) {
      removeTrackFromPlaylist(playlistId, track.id);
    }
    setShowMenu(false);
  };

  return (
    <div
      className={`apple-track-row ${isCurrent ? 'is-playing-current' : ''} ${showMenu ? 'menu-open' : ''}`}
      onClick={handleRowClick}
    >
      {/* Index / Live EQ */}
      <div className="apple-track-index">
        {isCurrent && isPlaying ? (
          <div className="apple-eq-mini">
            <span className="eq-pillar p1" />
            <span className="eq-pillar p2" />
            <span className="eq-pillar p3" />
          </div>
        ) : (
          <span className="index-digit">{index !== undefined ? index + 1 : ''}</span>
        )}
        <button
          className="apple-row-play-btn"
          aria-label={isCurrent && isPlaying ? 'Tạm dừng' : 'Phát'}
          onClick={(e) => { e.stopPropagation(); handleRowClick(); }}
        >
          {isCurrent && isPlaying ? <Pause size={14} strokeWidth={1.5} fill="currentColor" /> : <Play size={14} strokeWidth={1.5} fill="currentColor" />}
        </button>
      </div>

      {/* Thumbnail + Meta */}
      <div className="apple-track-main">
        <img
          src={getCompactThumbnail(track.thumbnail) || '/favicon.svg'}
          alt={track.title}
          className="apple-track-thumb"
          loading="lazy"
          decoding="async"
          width={40}
          height={40}
        />
        <div className="apple-track-info">
          <span className={`apple-song-name ${isCurrent ? 'coral-text' : ''}`}>
            {track.title}
          </span>
          <span className="apple-artist-name">
            {track.artist}
          </span>
        </div>
      </div>

      {/* Duration */}
      <div className="apple-track-duration">
        <span>{track.durationStr || '3:30'}</span>
      </div>

      {/* Actions */}
      <div className="apple-track-actions" onClick={(e) => e.stopPropagation()}>
        <button
          className={`apple-action-btn ${isLiked ? 'liked' : ''}`}
          onClick={() => toggleLikeTrack(track)}
          title={isLiked ? 'Bỏ thích' : 'Yêu thích'}
          aria-label={isLiked ? 'Bỏ thích' : 'Yêu thích'}
        >
          <Heart size={16} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
        </button>

        <div className="apple-menu-wrapper" ref={menuRef}>
          <button
            className="apple-action-btn"
            onClick={() => setShowMenu(!showMenu)}
            title="Tùy chọn"
            aria-label="Tùy chọn"
            aria-expanded={showMenu}
          >
            <MoreHorizontal size={16} strokeWidth={1.5} />
          </button>

          {showMenu && (
            <div className="apple-dropdown-glass" onClick={(e) => e.stopPropagation()}>
              <div className="dropdown-label">Thêm vào danh sách</div>
              <div className="dropdown-items-scroll">
                {playlists.filter(p => !p.isSystem).map(pl => (
                  <button
                    key={pl.id}
                    className="dropdown-btn-item"
                    onClick={() => handleAddToPl(pl.id, pl.name)}
                  >
                    <Plus size={14} strokeWidth={1.5} />
                    <span>{pl.name}</span>
                  </button>
                ))}
              </div>

              {playlistId && (
                <>
                  <div className="dropdown-sep" />
                  <button
                    className="dropdown-btn-item danger"
                    onClick={handleRemoveFromPl}
                  >
                    <Trash2 size={14} strokeWidth={1.5} />
                    <span>Xóa khỏi danh sách này</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Toast */}
      {addedToast && (
        <div className="apple-added-toast">
          <Check size={16} strokeWidth={1.5} color="var(--semantic-positive)" />
          <span>Đã thêm vào “{addedToast}”</span>
        </div>
      )}
    </div>
  );
}

export default memo(TrackItem);
