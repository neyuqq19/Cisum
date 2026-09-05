import React, { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useAudio } from '../context/AudioContext';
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
      // 1. Thử gọi qua endpoint resolve nội bộ
      let trackData = null;
      try {
        const res = await fetch(`/api/resolve?url=${encodeURIComponent(url.trim())}`);
        if (res.ok) {
          trackData = await res.json();
        }
      } catch (e) {}

      // 2. Nếu endpoint nội bộ chưa có, trích xuất ID và dùng oEmbed của Google
      if (!trackData) {
        let videoId = '';
        const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
        if (match) videoId = match[1];

        if (!videoId) {
          throw new Error('Link YouTube không hợp lệ. Vui lòng kiểm tra lại đường dẫn!');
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
      // Mặc định chọn playlist đầu tiên nếu có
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
      // Thêm vào liked songs nếu không chọn playlist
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
      <div className="modal-box paste-link-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="title-with-icon">
            <LinkIcon size={20} color="#1ED760" />
            <h2>Dán Link Bài Hát YouTube</h2>
          </div>
          <button className="btn-close-modal" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-sub">
            Nhập bất kỳ đường dẫn YouTube nào (ví dụ: https://www.youtube.com/watch?v=...) để nạp vào Cisum:
          </p>

          <form onSubmit={handleFetchInfo} className="paste-url-form">
            <div className="url-input-wrap">
              <input 
                type="text" 
                placeholder="Dán link bài hát YouTube vào đây..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoFocus
              />
              <button 
                type="submit" 
                className="btn-fetch"
                disabled={loading || !url.trim()}
              >
                {loading ? <Loader2 size={18} className="spin-slow" /> : 'Lấy thông tin'}
              </button>
            </div>
          </form>

          {error && <div className="error-alert">{error}</div>}

          {/* Preview Track Box */}
          {previewTrack && (
            <div className="track-preview-card">
              <img src={previewTrack.thumbnail} alt="" className="preview-thumb" />
              <div className="preview-meta">
                <div className="preview-title">{previewTrack.title}</div>
                <div className="preview-artist">{previewTrack.artist}</div>
                <div className="preview-duration">{previewTrack.durationStr}</div>
              </div>

              {/* Chọn playlist */}
              <div className="preview-actions-area">
                <div className="form-group select-pl-group">
                  <label>Thêm vào danh sách phát:</label>
                  <select 
                    value={selectedPlId}
                    onChange={(e) => setSelectedPlId(e.target.value)}
                    className="select-pl"
                  >
                    <option value="liked-songs">❤️ Bài hát yêu thích</option>
                    {playlists.filter(p => !p.isSystem).map(pl => (
                      <option key={pl.id} value={pl.id}>{pl.name}</option>
                    ))}
                  </select>
                </div>

                <div className="preview-btns">
                  <button className="btn-secondary" onClick={handlePlayNow}>
                    <Play size={14} />
                    <span>Phát ngay</span>
                  </button>
                  <button className="btn-primary" onClick={handleConfirmAdd}>
                    <Check size={16} />
                    <span>Thêm vào Playlist</span>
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
