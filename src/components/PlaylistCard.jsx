import React, { useMemo, memo } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import { Play } from 'lucide-react';

function PlaylistCard({ playlist }) {
  const { setActiveView, tracksById } = useLibrary();
  const { playTrack } = useAudio();

  const playlistTracks = useMemo(
    () => (playlist?.trackIds || []).map(id => tracksById.get(id)).filter(Boolean),
    [playlist?.trackIds, tracksById]
  );

  if (!playlist) return null;

  const handlePlayClick = (e) => {
    e.stopPropagation();
    if (playlistTracks.length > 0) {
      playTrack(playlistTracks[0], playlistTracks);
    }
  };

  return (
    <div
      className="apple-playlist-card"
      onClick={() => setActiveView(playlist.id)}
    >
      <div className="apple-card-artwork">
        <img
          src={playlist.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80'}
          alt={playlist.name}
          className="apple-card-img"
          loading="lazy"
          decoding="async"
        />
        <button
          className="apple-card-play-circle"
          onClick={handlePlayClick}
          title="Phát ngay"
          aria-label={`Phát ${playlist.name}`}
        >
          <Play size={16} strokeWidth={1.5} fill="currentColor" style={{ marginLeft: 1 }} />
        </button>
      </div>

      <div className="apple-card-meta">
        <h3 className="apple-card-title">{playlist.name}</h3>
        <p className="apple-card-desc">
          {playlist.description || `${playlist.trackIds?.length || 0} bài`}
        </p>
      </div>
    </div>
  );
}

export default memo(PlaylistCard);
