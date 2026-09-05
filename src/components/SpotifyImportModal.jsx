import React, { useState, useEffect } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { saveTrack, savePlaylist } from '../services/db';
import { X, Sparkles, Loader2, Music, Check, Settings2, HelpCircle, Key, ChevronDown, ChevronUp, AlertCircle, FileText } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function SpotifyImportModal({ isOpen, onClose }) {
  const { setActiveView, importPlaylist } = useLibrary();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  // Spotify API Credentials
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');

  // Load saved credentials from localStorage
  useEffect(() => {
    const savedId = localStorage.getItem('cisum_spotify_client_id') || '';
    const savedSecret = localStorage.getItem('cisum_spotify_client_secret') || '';
    setClientId(savedId);
    setClientSecret(savedSecret);
  }, []);

  const handleSaveCredentials = (id, secret) => {
    setClientId(id);
    setClientSecret(secret);
    localStorage.setItem('cisum_spotify_client_id', id.trim());
    localStorage.setItem('cisum_spotify_client_secret', secret.trim());
  };

  if (!isOpen) return null;

  const handleFetch = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError('');
    setPreview(null);

    try {
      let fetchUrl = `/api/spotify-import?url=${encodeURIComponent(url.trim())}`;
      if (clientId.trim() && clientSecret.trim()) {
        fetchUrl += `&clientId=${encodeURIComponent(clientId.trim())}&clientSecret=${encodeURIComponent(clientSecret.trim())}`;
      }

      const res = await fetch(fetchUrl);
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Không thể lấy dữ liệu playlist từ Spotify.');
      }

      setPreview(data);
    } catch (err) {
      setError(err.message || 'Lỗi khi lấy playlist. Hãy đảm bảo playlist công khai!');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || !preview.tracks.length) return;
    setImporting(true);
    setError('');

    try {
      const newPlaylist = {
        id: 'pl-spotify-' + Date.now(),
        name: preview.name,
        description: preview.description || `Đồng bộ từ Spotify (${preview.tracks.length} bài hát)`,
        coverUrl: preview.coverUrl,
        trackIds: preview.tracks.map(t => t.id),
        isSystem: false,
        createdAt: Date.now()
      };

      await importPlaylist(newPlaylist, preview.tracks);

      try {
        confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {}

      onClose();
      setUrl('');
      setPreview(null);
    } catch (err) {
      setError('Lỗi khi lưu playlist: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box spotify-import-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="title-with-icon">
            <div className="spotify-icon-pill">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#1ED760">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10A10 10 0 0 0 12 2zm4.586 14.424a.627.627 0 0 1-.86.208c-2.355-1.439-5.32-1.765-8.814-.967a.627.627 0 1 1-.28-1.222c3.824-.874 7.108-.506 9.746 1.118a.627.627 0 0 1 .208.863zm1.224-2.724a.784.784 0 0 1-1.077.258c-2.697-1.658-6.808-2.138-9.998-1.17a.784.784 0 1 1-.453-1.5c3.642-1.107 8.18-.574 11.27 1.335a.785.785 0 0 1 .258 1.077zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.94.94 0 1 1-.55-1.797c3.528-1.07 9.4-0.865 13.167 1.372a.94.94 0 0 1-.999 1.58z"/>
              </svg>
            </div>
            <h2>Đồng bộ Playlist từ Spotify</h2>
          </div>
          <button className="btn-close-modal" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          <p className="modal-sub">
            Dán đường link playlist Spotify của bạn để tự động nhập bài hát vào Cisum:
          </p>

          <form onSubmit={handleFetch} className="paste-url-form">
            <div className="url-input-wrap">
              <input 
                type="text" 
                placeholder="https://open.spotify.com/playlist/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoFocus
              />
              <button 
                type="submit" 
                className="btn-fetch"
                disabled={loading || !url.trim()}
              >
                {loading ? <Loader2 size={18} className="spin-slow" /> : 'Lấy bài hát'}
              </button>
            </div>
          </form>

          {/* Expandable Section: Spotify API Settings để vượt giới hạn 100 bài */}
          <div className="spotify-api-accordion">
            <button 
              type="button"
              className="accordion-toggle-btn"
              onClick={() => setShowApiSettings(!showApiSettings)}
            >
              <div className="toggle-left">
                <Key size={16} color="#1ED760" />
                <span>
                  {clientId && clientSecret ? '🟢 Đã kết nối Spotify API (Lấy đủ 100% bài hát)' : '⚙️ Playlist có trên 100 bài? Kết nối Spotify API để lấy đủ'}
                </span>
              </div>
              {showApiSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showApiSettings && (
              <div className="accordion-content-box">
                <p className="api-explain">
                  Spotify giới hạn xem trước mặc định chỉ <strong>100 bài</strong>. Để lấy đủ toàn bộ danh sách (kể cả 215, 500 hay 1000 bài), bạn có thể thêm <strong>Client ID</strong> và <strong>Client Secret</strong> (tạo miễn phí 100% trong 30 giây):
                </p>

                <div className="api-instructions-list">
                  <div>1. Đăng nhập vào <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a></div>
                  <div>2. Bấm <strong>Create app</strong> (Tên: <em>Cisum</em>, Redirect URI: điền <code>http://127.0.0.1:5173/callback</code> hoặc <code>https://example.com/callback</code>)</div>
                  <div>3. Vào <strong>Settings</strong> của app &rarr; Copy <strong>Client ID</strong> và <strong>Client Secret</strong> dán vào đây:</div>
                </div>

                <div className="api-inputs-grid">
                  <div className="form-group">
                    <label>Client ID:</label>
                    <input 
                      type="text" 
                      placeholder="Dán Client ID vào đây..."
                      value={clientId}
                      onChange={(e) => handleSaveCredentials(e.target.value, clientSecret)}
                    />
                  </div>
                  <div className="form-group">
                    <label>Client Secret:</label>
                    <input 
                      type="password" 
                      placeholder="Dán Client Secret vào đây..."
                      value={clientSecret}
                      onChange={(e) => handleSaveCredentials(clientId, e.target.value)}
                    />
                  </div>
                </div>

                {clientId && clientSecret && (
                  <div className="credentials-saved-badge">
                    <Check size={14} color="#1ED760" />
                    <span>Đã lưu thông tin API! Bây giờ bấm <strong>"Lấy bài hát"</strong> ở trên sẽ tải đủ toàn bộ danh sách.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && <div className="error-alert">{error}</div>}

          {/* Preview Playlist Card */}
          {preview && (
            <div className="spotify-preview-container">
              <div className="spotify-preview-header">
                <img src={preview.coverUrl} alt="" className="spotify-pl-cover" />
                <div className="spotify-pl-info">
                  <div className="badge-row">
                    <span className="spotify-badge-tag">SPOTIFY PLAYLIST</span>
                    {preview.isFullList ? (
                      <span className="full-badge">ĐÃ LẤY ĐỦ 100% ({preview.total} BÀI)</span>
                    ) : (
                      preview.hasMoreThan100 && (
                        <span className="limit-warning-badge" onClick={() => setShowApiSettings(true)}>
                          ⚠️ 100 BÀI ĐẦU (BẤM ĐỂ LẤY ĐỦ)
                        </span>
                      )
                    )}
                  </div>
                  <h3 className="spotify-pl-name">{preview.name}</h3>
                  <p className="spotify-pl-meta">
                    {preview.total} bài hát được tìm thấy
                  </p>
                </div>
              </div>

              {preview.usedFallback ? (
                <div className="hundred-limit-note" style={{ background: 'rgba(59, 130, 246, 0.1)', borderColor: 'rgba(59, 130, 246, 0.3)' }}>
                  <AlertCircle size={15} color="#60A5FA" />
                  <span>
                    Spotify giới hạn quyền đọc playlist qua API bên thứ ba. Cisum đã tự động lấy <strong>100 bài hát đầu tiên</strong> của playlist <em>"{preview.name}"</em> để bạn nghe ngay!
                  </span>
                </div>
              ) : (
                !preview.isFullList && preview.hasMoreThan100 && (
                  <div className="hundred-limit-note">
                    <AlertCircle size={15} color="#F59E0B" />
                    <span>
                      Playlist có 215 bài (vượt trần 100 bài của Spotify Embed). Cisum đã lấy <strong>100 bài hát đầu tiên</strong> để bạn thưởng thức ngay lập tức!
                    </span>
                  </div>
                )
              )}

              {/* Sample Tracklist Preview */}
              <div className="spotify-tracklist-scroll">
                {preview.tracks.slice(0, 15).map((t, idx) => (
                  <div key={t.id} className="spotify-preview-track-row">
                    <span className="sp-idx">{idx + 1}</span>
                    <div className="sp-meta">
                      <span className="sp-title">{t.title}</span>
                      <span className="sp-artist">{t.artist}</span>
                    </div>
                    <span className="sp-dur">{t.durationStr}</span>
                  </div>
                ))}
                {preview.total > 15 && (
                  <div className="spotify-more-hint">
                    ... và thêm {preview.total - 15} bài hát khác
                  </div>
                )}
              </div>

              <div className="spotify-modal-actions">
                <button 
                  className="btn-apple-primary w-full"
                  onClick={handleConfirmImport}
                  disabled={importing}
                >
                  {importing ? (
                    <>
                      <Loader2 size={16} className="spin-slow" />
                      <span>Đang nạp {preview.total} bài hát vào Cisum...</span>
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      <span>Nhập {preview.total} bài hát vào Cisum</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
