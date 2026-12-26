import React, { useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { X, Plus } from 'lucide-react';

const COVER_PRESETS = [
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=400&auto=format&fit=crop&q=80'
];

export default function CreatePlaylistModal() {
  const { isCreateModalOpen, setIsCreateModalOpen, createPlaylist } = useLibrary();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [coverUrl, setCoverUrl] = useState(COVER_PRESETS[0]);

  if (!isCreateModalOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    await createPlaylist(name.trim(), desc.trim(), coverUrl);

    setName('');
    setDesc('');
    setIsCreateModalOpen(false);
  };

  return (
    <div className="modal-overlay" onClick={() => setIsCreateModalOpen(false)}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Tạo danh sách phát mới">
        <div className="modal-header">
          <h2>Tạo danh sách phát</h2>
          <button className="btn-close-modal" onClick={() => setIsCreateModalOpen(false)} aria-label="Đóng">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleCreate} className="modal-form">
          <div className="modal-form-content">
            <div className="cover-picker-col">
              <img src={coverUrl} alt="Ảnh bìa xem trước" className="cover-preview-img" />
              <div className="preset-choices">
                <span>Ảnh bìa mẫu</span>
                <div className="preset-thumbnails">
                  {COVER_PRESETS.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt=""
                      className={`preset-thumb ${coverUrl === url ? 'selected' : ''}`}
                      onClick={() => setCoverUrl(url)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="input-fields-col">
              <div className="form-group">
                <label>Tên danh sách phát</label>
                <input
                  type="text"
                  placeholder="Nhạc buổi tối"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="form-group">
                <label>Mô tả (tùy chọn)</label>
                <textarea
                  rows="3"
                  placeholder="Ghi chú ngắn cho danh sách phát"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>URL ảnh bìa</label>
                <input
                  type="url"
                  placeholder="https://"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={!name.trim()}
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Tạo danh sách</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
