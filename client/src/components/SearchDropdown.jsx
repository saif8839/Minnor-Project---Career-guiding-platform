import { useSelector, useDispatch } from 'react-redux';
import { useEffect, useRef } from 'react';
import { setDropdownOpen } from '../store/slices/searchSlice';

const categoryColors = {
  class: 'chip-purple',
  stream: 'chip-cyan',
  subject: 'chip-green',
  branch: 'chip-amber',
  job: 'chip-cyan',
  skill: 'chip-green',
};

const categoryIcons = {
  class: '🏫',
  stream: '🌊',
  subject: '📖',
  branch: '🎓',
  job: '💼',
  skill: '⚡',
};

export default function SearchDropdown({ onSelect }) {
  const dispatch = useDispatch();
  const { results, dropdownOpen, loading, error } = useSelector((s) => s.search);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        dispatch(setDropdownOpen(false));
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [dispatch]);

  if (!dropdownOpen) return null;

  return (
    <div
      ref={dropdownRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 card shadow-2xl shadow-black/50 overflow-hidden animate-fade-in-up"
    >
      {loading && (
        <div className="p-4 flex items-center gap-3 text-slate-400">
          <div className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Searching...</span>
        </div>
      )}

      {!loading && results.length === 0 && (
        <div className="p-6 text-center">
          <div className="text-2xl mb-2">🔍</div>
          <p className="text-slate-400 text-sm">{error || 'No results found. Try a different term.'}</p>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="max-h-80 overflow-y-auto divide-y divide-cyan-900/30">
          {results.map((node) => (
            <button
              key={node._id}
              onClick={() => onSelect(node)}
              className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-cyan-400/5 transition-colors group"
              id={`search-result-${node._id}`}
            >
              <span className="text-xl flex-shrink-0">{node.icon || categoryIcons[node.category] || '📌'}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-white font-semibold text-sm group-hover:text-cyan-400 transition-colors">
                    {node.label}
                  </span>
                  <span className={`chip ${categoryColors[node.category] || 'chip-cyan'} text-[10px] py-0.5 px-2`}>
                    {node.category}
                  </span>
                </div>
                {node.description && (
                  <p className="text-slate-500 text-xs mt-0.5 truncate">{node.description}</p>
                )}
              </div>
              <svg className="w-4 h-4 text-slate-600 group-hover:text-cyan-400 transition-colors flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>
      )}

      <div className="px-4 py-2 border-t border-cyan-900/30 bg-cyan-400/5">
        <p className="text-[11px] text-slate-500">
          {results.length} result{results.length !== 1 ? 's' : ''} · Click any to start your career tree
        </p>
      </div>
    </div>
  );
}
