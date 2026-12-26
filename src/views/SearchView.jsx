import React, { useState, useRef } from 'react';
import TrackItem from '../components/TrackItem';
import { apiUrl } from '../services/nativeAudio';
import { Search as SearchIcon, X, Loader2, Music2, ArrowUpRight } from 'lucide-react';

const SUGGEST_CHIPS = [
  'Sơn Tùng M-TP',
  'Đen Vâu',
  'Lofi Chill',
  'V-Pop',
  'Taylor Swift',
  'Acoustic',
  'Workout',
  'K-Pop'
];

const BROWSE_GENRES = [
  { name: 'V-Pop', sub: 'Nhạc Việt thịnh hành', dotColor: '#e5484d', query: 'V-Pop hay nhất' },
  { name: 'Lofi & Thư giãn', sub: 'Nhịp chậm dễ tập trung', dotColor: '#8e8e93', query: 'Lofi chill beats study' },
  { name: 'Acoustic', sub: 'Mộc mạc và nhẹ nhàng', dotColor: '#5ea4b8', query: 'Acoustic Việt Nam chill' },
  { name: 'Rap & Hip-Hop', sub: 'Rap Việt và quốc tế', dotColor: '#d99b38', query: 'Rap Việt thịnh hành' },
  { name: 'US-UK', sub: 'Bảng xếp hạng quốc tế', dotColor: '#b07a9b', query: 'Billboard Hot 100 songs' },
  { name: 'EDM & Dance', sub: 'Tiết tấu nhanh và sôi động', dotColor: '#4cc38a', query: 'Best EDM festival remix' },
];

export default function SearchView() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const searchTimeoutRef = useRef(null);

  const executeSearch = async (searchQuery) => {
    if (!searchQuery.trim()) {
      setResults([]);
      setLoading(false);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);

    try {
      const res = await fetch(apiUrl(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`));
      if (res.ok) {
        const data = await res.json();
        setResults(data.results || []);
      } else {
        setResults([]);
      }
    } catch (err) {
      console.error('Lỗi tìm kiếm:', err);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);

    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (!val.trim()) {
      setResults([]);
      setHasSearched(false);
      return;
    }

    searchTimeoutRef.current = setTimeout(() => {
      executeSearch(val);
    }, 450);
  };

  const handleChipClick = (chip) => {
    setQuery(chip);
    executeSearch(chip);
  };

  const clearQuery = () => {
    setQuery('');
    setResults([]);
    setHasSearched(false);
  };

  return (
    <div className="apple-search-view">
      {/* Search Input */}
      <div className="apple-search-top-box">
        <h1 className="apple-page-title">Tìm kiếm</h1>

        <div className="apple-search-input-container">
          <SearchIcon size={16} strokeWidth={1.5} className="apple-search-icon-left" />
          <input
            type="text"
            placeholder="Tìm bài hát hoặc nghệ sĩ"
            value={query}
            onChange={handleInputChange}
            autoFocus
          />
          {query && (
            <button className="apple-search-clear-btn" onClick={clearQuery} aria-label="Xóa từ khóa">
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Suggest Chips */}
        <div className="apple-suggest-chips-scroll">
          {SUGGEST_CHIPS.map((chip, i) => (
            <button
              key={i}
              className={`apple-suggest-pill ${query === chip ? 'active' : ''}`}
              onClick={() => handleChipClick(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="apple-loading-box">
          <Loader2 size={24} strokeWidth={1.5} className="spinning" />
          <span>Đang tìm trên YouTube</span>
        </div>
      )}

      {/* Results */}
      {!loading && hasSearched && (
        <div className="apple-results-container">
          <div className="apple-results-header">
            <h2>Kết quả cho “{query}”</h2>
            <span className="apple-results-count">{results.length} bài</span>
          </div>

          {results.length > 0 ? (
            <div className="apple-tracklist-rows">
              {results.map((track, idx) => (
                <TrackItem
                  key={track.id}
                  track={track}
                  index={idx}
                  trackList={results}
                />
              ))}
            </div>
          ) : (
            <div className="apple-no-results">
              <Music2 size={36} strokeWidth={1.5} color="var(--text-muted)" />
              <h3>Không tìm thấy bài hát</h3>
              <p>Thử tìm kiếm với từ khóa khác.</p>
            </div>
          )}
        </div>
      )}

      {/* Browse Genres */}
      {!loading && !hasSearched && (
        <div className="apple-browse-section">
          <h2>Thể loại</h2>
          <div className="apple-browse-grid">
            {BROWSE_GENRES.map((g, i) => (
              <div
                key={i}
                className="apple-genre-card"
                onClick={() => handleChipClick(g.query)}
              >
                <div className="genre-card-top">
                  <span
                    className="genre-status-dot"
                    style={{ backgroundColor: g.dotColor }}
                  />
                  <ArrowUpRight size={16} strokeWidth={1.5} color="var(--text-muted)" />
                </div>
                <div>
                  <span className="genre-card-name">{g.name}</span>
                  <span className="genre-card-sub">{g.sub}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
