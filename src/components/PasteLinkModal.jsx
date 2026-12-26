import React, { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
import { apiUrl } from '../services/nativeAudio';
import { X, Link as LinkIcon, Loader2, Play, Check } from 'lucide-react';

export default function PasteLinkModal({ isOpen, onClose }) {
  const { playlists, addTrackToPlaylist } = useLibrary();
  const { playTrack } = useAudio();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [previewTrack, setPreviewTrack] = useState(null);
  const [selectedPlId, setSelectedPlId] = useState('');

  if (!isOpen) return null;

  const handleFetchInfo = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError('');
    setPreviewTrack(null);

    try {
      let trackData = null;
      try {
        const res = await fetch(apiUrl(`/api/resolve?url=${encodeURIComponent(url.trim())}`));
        if (res.ok) {
          trackData = await res.json();
        }
      } catch (e) {}

      if (!trackData) {
        let videoId = '';
        const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
        if (match) videoId = match[1];

        if (!videoId) {
          throw new Error('Link YouTube không hợp lệ. Vui lòng kiểm tra lại đường dẫn.');
        }

        const oembedRes = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
        const oembed = await oembedRes.json();

        trackData = {
          id: videoId,
          title: oembed.title || 'Bài hát YouTube',
          artist: oembed.author_name || 'Nghệ sĩ YouTube',
          duration: 210,
          durationStr: '3:30',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${videoId}`
        };
      }

      setPreviewTrack(trackData);
      const userPls = playlists.filter(p => !p.isSystem);
      if (userPls.length > 0 && !selectedPlId) {
        setSelectedPlId(userPls[0].id);
      }
    } catch (err) {
      setError(err.message || 'Không thể lấy thông tin bài hát từ link này.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAdd = () => {
    if (!previewTrack) return;

    if (selectedPlId) {
      addTrackToPlaylist(selectedPlId, previewTrack);
    } else {
      addTrackToPlaylist('liked-songs', previewTrack);
    }

    onClose();
    setUrl('');
    setPreviewTrack(null);
  };

  const handlePlayNow = () => {
    if (previewTrack) {
      playTrack(previewTrack);
      handleConfirmAdd();
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box paste-link-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Dán link YouTube">
        <div className="modal-header">
          <div className="title-with-icon">
            <div className="modal-icon-box">
              <LinkIcon size={16} strokeWidth={1.5} />
            </div>
            <h2>Dán link YouTube</h2>
          </div>
          <button className="btn-close-modal" onClick={onClose} aria-label="Đóng">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-sub">
            Nhập đường dẫn video YouTube để lấy thông tin và thêm vào thư viện.
          </p>

          <form onSubmit={handleFetchInfo} className="paste-url-form">
            <div className="url-input-wrap">
              <input
                type="text"
                placeholder="https://www.youtube.com/watch?v="
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoFocus
              />
              <button
                type="submit"
                className="btn-fetch"
                disabled={loading || !url.trim()}
              >
                {loading ? <Loader2 size={16} strokeWidth={1.5} className="spinning" /> : 'Lấy thông tin'}
              </button>
            </div>
          </form>

          {error && <div className="error-alert">{error}</div>}

          {previewTrack && (
            <div className="track-preview-card">
              <img src={previewTrack.thumbnail} alt="" className="preview-thumb" />
              <div className="preview-meta">
                <div className="preview-title">{previewTrack.title}</div>
                <div className="preview-artist">{previewTrack.artist}</div>
                <div className="preview-duration">{previewTrack.durationStr}</div>
              </div>

              <div className="preview-actions-area">
                <div className="form-group">
                  <label>Thêm vào danh sách phát</label>
                  <select
                    value={selectedPlId}
                    onChange={(e) => setSelectedPlId(e.target.value)}
                    className="select-pl"
                  >
                    <option value="liked-songs">Bài hát đã thích</option>
                    {playlists.filter(p => !p.isSystem).map(pl => (
                      <option key={pl.id} value={pl.id}>{pl.name}</option>
                    ))}
                  </select>
                </div>

                <div className="preview-btns">
                  <button className="btn-secondary" onClick={handlePlayNow}>
                    <Play size={16} strokeWidth={1.5} />
                    <span>Phát ngay</span>
                  </button>
                  <button className="btn-primary" onClick={handleConfirmAdd}>
                    <Check size={16} strokeWidth={1.5} />
                    <span>Thêm vào danh sách</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
