import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect, useCallback } from 'react';
import { searchNodes, setQuery, setDropdownOpen, clearSearch } from '../store/slices/searchSlice';
import { setRootNode } from '../store/slices/treeSlice';
import SearchDropdown from './SearchDropdown';

export default function SearchBar({ large = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { query, loading } = useSelector((s) => s.search);
  const [localQuery, setLocalQuery] = useState('');
  const debounceRef = useRef(null);
  const inputRef = useRef(null);

  const handleChange = useCallback((e) => {
    const val = e.target.value;
    setLocalQuery(val);
    dispatch(setQuery(val));

    clearTimeout(debounceRef.current);
    if (val.trim().length >= 2) {
      debounceRef.current = setTimeout(() => {
        dispatch(searchNodes(val.trim()));
      }, 300);
    } else {
      dispatch(setDropdownOpen(false));
    }
  }, [dispatch]);

  const handleSelect = (node) => {
    dispatch(setRootNode(node));
    dispatch(clearSearch());
    setLocalQuery('');
    navigate('/tree');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      dispatch(setDropdownOpen(false));
      inputRef.current?.blur();
    }
  };

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  return (
    <div className="relative w-full">
      <div className={`relative flex items-center ${large ? 'border-b-2 border-cyan-400' : 'border border-cyan-900/60 rounded-xl bg-[#0F1626]'}`}>
        {/* Search icon */}
        <div className={`${large ? 'pl-2 pr-4' : 'pl-4'} text-cyan-400 flex-shrink-0`}>
          {loading ? (
            <div className="w-5 h-5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          ) : (
            <svg className={`${large ? 'w-6 h-6' : 'w-5 h-5'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          )}
        </div>

        <input
          ref={inputRef}
          type="text"
          value={localQuery}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => localQuery.trim().length >= 2 && dispatch(setDropdownOpen(true))}
          placeholder={large ? 'Search a class, subject, job, college branch, skill...' : 'Search...'}
          className={`w-full bg-transparent text-white placeholder-slate-500 focus:outline-none font-medium ${
            large
              ? 'py-5 pr-4 text-xl sm:text-2xl'
              : 'py-3 pr-4 text-base'
          }`}
          id="main-search-input"
          autoComplete="off"
        />

        {localQuery && (
          <button
            onClick={() => { setLocalQuery(''); dispatch(clearSearch()); }}
            className="pr-3 text-slate-500 hover:text-slate-300 transition-colors flex-shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <SearchDropdown onSelect={handleSelect} />
    </div>
  );
}
