import React, { useState, useEffect } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { apiUrl } from '../services/nativeAudio';
import { X, Loader2, Check, Key, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';

export default function SpotifyImportModal({ isOpen, onClose }) {
  const { importPlaylist } = useLibrary();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);

  const [showApiSettings, setShowApiSettings] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');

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
      let fetchUrl = apiUrl(`/api/spotify-import?url=${encodeURIComponent(url.trim())}`);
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
      setError(err.message || 'Lỗi khi lấy playlist. Hãy đảm bảo playlist ở chế độ công khai.');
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
        description: preview.description || `Đồng bộ từ Spotify (${preview.tracks.length} bài)`,
        coverUrl: preview.coverUrl,
        trackIds: preview.tracks.map(t => t.id),
        isSystem: false,
        createdAt: Date.now()
      };

      await importPlaylist(newPlaylist, preview.tracks);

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
      <div className="modal-box spotify-import-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Nhập playlist từ Spotify">
        <div className="modal-header">
          <div className="title-with-icon">
            <div className="modal-icon-box">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10A10 10 0 0 0 12 2zm4.586 14.424a.627.627 0 0 1-.86.208c-2.355-1.439-5.32-1.765-8.814-.967a.627.627 0 1 1-.28-1.222c3.824-.874 7.108-.506 9.746 1.118a.627.627 0 0 1 .208.863zm1.224-2.724a.784.784 0 0 1-1.077.258c-2.697-1.658-6.808-2.138-9.998-1.17a.784.784 0 1 1-.453-1.5c3.642-1.107 8.18-.574 11.27 1.335a.785.785 0 0 1 .258 1.077zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.94.94 0 1 1-.55-1.797c3.528-1.07 9.4-0.865 13.167 1.372a.94.94 0 0 1-.999 1.58z"/>
              </svg>
            </div>
            <h2>Nhập playlist từ Spotify</h2>
          </div>
          <button className="btn-close-modal" onClick={onClose} aria-label="Đóng">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-sub">
            Dán đường dẫn playlist Spotify công khai để nhập danh sách bài hát vào Cisum.
          </p>

          <form onSubmit={handleFetch} className="paste-url-form">
            <div className="url-input-wrap">
              <input
                type="text"
                placeholder="https://open.spotify.com/playlist/"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoFocus
              />
              <button
                type="submit"
                className="btn-fetch"
                disabled={loading || !url.trim()}
              >
                {loading ? <Loader2 size={16} strokeWidth={1.5} className="spinning" /> : 'Lấy bài hát'}
              </button>
            </div>
          </form>

          {/* Spotify API Settings Accordion */}
          <div className="spotify-api-accordion">
            <button
              type="button"
              className="accordion-toggle-btn"
              onClick={() => setShowApiSettings(!showApiSettings)}
            >
              <div className="toggle-left">
                {clientId && clientSecret ? (
                  <span className="status-dot-inline online" />
                ) : (
                  <Key size={16} strokeWidth={1.5} />
                )}
                <span>
                  {clientId && clientSecret
                    ? 'Đã kết nối Spotify API'
                    : 'Playlist trên 100 bài? Kết nối Spotify API'}
                </span>
              </div>
              {showApiSettings ? <ChevronUp size={16} strokeWidth={1.5} /> : <ChevronDown size={16} strokeWidth={1.5} />}
            </button>

            {showApiSettings && (
              <div className="accordion-content-box">
                <p className="api-explain">
                  Chế độ xem trước mặc định của Spotify giới hạn 100 bài. Thêm <strong>Client ID</strong> và <strong>Client Secret</strong> để tải đầy đủ danh sách.
                </p>

                <div className="api-instructions-list">
                  <div>1. Mở <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a></div>
                  <div>2. Chọn Create app (tên: Cisum, Redirect URI: <code>http://127.0.0.1:5173/callback</code>)</div>
                  <div>3. Vào Settings, sao chép Client ID và Client Secret vào bên dưới</div>
                </div>

                <div className="api-inputs-grid">
                  <div className="form-group">
                    <label>Client ID</label>
                    <input
                      type="text"
                      placeholder="Client ID"
                      value={clientId}
                      onChange={(e) => handleSaveCredentials(e.target.value, clientSecret)}
                    />
                  </div>
                  <div className="form-group">
                    <label>Client Secret</label>
                    <input
                      type="password"
                      placeholder="Client Secret"
                      value={clientSecret}
                      onChange={(e) => handleSaveCredentials(clientId, e.target.value)}
                    />
                  </div>
                </div>

                {clientId && clientSecret && (
                  <div className="credentials-saved-badge">
                    <Check size={14} strokeWidth={1.5} />
                    <span>Đã lưu thông tin API. Nhấn “Lấy bài hát” để tải toàn bộ danh sách.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && <div className="error-alert">{error}</div>}

          {preview && (
            <div className="spotify-preview-container">
              <div className="spotify-preview-header">
                <img src={preview.coverUrl} alt="" className="spotify-pl-cover" />
                <div className="spotify-pl-info">
                  <div className="badge-row">
                    <span className="spotify-badge-tag">Spotify playlist</span>
                    {preview.isFullList ? (
                      <span className="full-badge">Đầy đủ ({preview.total})</span>
                    ) : (
                      preview.hasMoreThan100 && (
                        <button
                          type="button"
                          className="limit-warning-badge"
                          onClick={() => setShowApiSettings(true)}
                        >
                          100 bài đầu — Kết nối API
                        </button>
                      )
                    )}
                  </div>
                  <h3 className="spotify-pl-name">{preview.name}</h3>
                  <p className="spotify-pl-meta">{preview.total} bài</p>
                </div>
              </div>

              {preview.usedFallback ? (
                <div className="hundred-limit-note">
                  <AlertCircle size={16} strokeWidth={1.5} />
                  <span>
                    Spotify giới hạn đọc trực tiếp playlist này. Cisum đã lấy {preview.total} bài đầu tiên của “{preview.name}”.
                  </span>
                </div>
              ) : (
                !preview.isFullList && preview.hasMoreThan100 && (
                  <div className="hundred-limit-note">
                    <AlertCircle size={16} strokeWidth={1.5} />
                    <span>
                      Danh sách vượt quá giới hạn 100 bài của Spotify Embed. Cisum đã lấy {preview.total} bài đầu tiên.
                    </span>
                  </div>
                )
              )}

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
                    Còn {preview.total - 15} bài khác
                  </div>
                )}
              </div>

              <div className="spotify-modal-actions">
                <button
                  className="btn-primary w-full"
                  onClick={handleConfirmImport}
                  disabled={importing}
                >
                  {importing ? (
                    <>
                      <Loader2 size={16} strokeWidth={1.5} className="spinning" />
                      <span>Đang nhập {preview.total} bài</span>
                    </>
                  ) : (
                    <>
                      <Check size={16} strokeWidth={1.5} />
                      <span>Nhập {preview.total} bài vào Cisum</span>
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
