import React, { useState, useRef } from 'react';
import TrackItem from '../components/TrackItem';
import { Search as SearchIcon, X, Loader2, Music2 } from 'lucide-react';

const SUGGEST_CHIPS = [
  'Sơn Tùng M-TP',
  'Đen Vâu',
  'Lofi Chill thư giãn',
  'V-Pop thịnh hành',
  'Taylor Swift',
  'Acoustic nhẹ nhàng',
  'Gym & Workout',
  'K-Pop Top Hits'
];

const APPLE_BROWSE_GENRES = [
  { name: 'V-Pop', gradient: 'linear-gradient(135deg, #FA2D48 0%, #FF5277 100%)', query: 'V-Pop hay nhất' },
  { name: 'Lofi & Thư Giãn', gradient: 'linear-gradient(135deg, #7B2CBF 0%, #9D4EDD 100%)', query: 'Lofi chill beats study' },
  { name: 'Acoustic Mộc', gradient: 'linear-gradient(135deg, #06B6D4 0%, #3B82F6 100%)', query: 'Acoustic Việt Nam chill' },
  { name: 'Rap & Hip-Hop', gradient: 'linear-gradient(135deg, #F59E0B 0%, #EF4444 100%)', query: 'Rap Việt thịnh hành' },
  { name: 'US-UK Hits', gradient: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 100%)', query: 'Billboard Hot 100 songs' },
  { name: 'EDM & Dance', gradient: 'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)', query: 'Best EDM festival remix' },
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
      const res = await fetch(`/api/search?q=${encodeURIComponent(searchQuery.trim())}`);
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
      {/* Search Input Box */}
      <div className="apple-search-top-box">
        <h1 className="apple-page-title">Tìm kiếm</h1>
        
        <div className="apple-search-input-container">
          <SearchIcon size={19} className="apple-search-icon-left" />
          <input 
            type="text" 
            placeholder="Nghệ sĩ, bài hát hoặc lời bài hát trên YouTube..."
            value={query}
            onChange={handleInputChange}
            autoFocus
          />
          {query && (
            <button className="apple-search-clear-btn" onClick={clearQuery}>
              <X size={17} />
            </button>
          )}
        </div>

        {/* Suggest Pills */}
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

      {/* Loading Indicator */}
      {loading && (
        <div className="apple-loading-box">
          <Loader2 size={36} className="spin-slow" color="#FA2D48" />
          <span>Đang tìm kiếm trên YouTube...</span>
        </div>
      )}

      {/* Results */}
      {!loading && hasSearched && (
        <div className="apple-results-container">
          <div className="apple-results-header">
            <h2>Kết quả cho "{query}"</h2>
            <span className="apple-results-count">{results.length} bài hát</span>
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
              <Music2 size={48} color="rgba(255,255,255,0.3)" />
              <h3>Không tìm thấy bài hát</h3>
              <p>Hãy thử tìm kiếm với từ khóa khác nhé.</p>
            </div>
          )}
        </div>
      )}

      {/* Apple Music Genre Browse Cards */}
      {!loading && !hasSearched && (
        <div className="apple-browse-section">
          <h2>Khám phá theo thể loại</h2>
          <div className="apple-browse-grid">
            {APPLE_BROWSE_GENRES.map((g, i) => (
              <div 
                key={i} 
                className="apple-genre-card"
                style={{ background: g.gradient }}
                onClick={() => handleChipClick(g.query)}
              >
                <span className="genre-card-name">{g.name}</span>
                <Music2 size={44} className="genre-watermark" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
