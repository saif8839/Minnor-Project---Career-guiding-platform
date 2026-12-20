import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { searchNodes, setQuery, setDropdownOpen, clearSearch } from '../store/slices/searchSlice';
import { setRootNode } from '../store/slices/treeSlice';
import SearchDropdown from './SearchDropdown';
import Tooltip from './ui/Tooltip';

export default function SearchBar({ large = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading } = useSelector((s) => s.search);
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
        dispatch(searchNodes({ query: val.trim() }));
      }, 300);
    } else {
      dispatch(setDropdownOpen(false));
    }
  }, [dispatch]);

  const handleSelect = (node) => {
    clearTimeout(debounceRef.current);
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

  const handleClear = () => {
    clearTimeout(debounceRef.current);
    setLocalQuery('');
    dispatch(clearSearch());
  };

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  return (
    <div className="relative w-full" role="search">
      <div
        className={`relative flex items-center rounded-xl border bg-surface/75 backdrop-blur-xl transition-all duration-200 focus-within:border-coral/60 focus-within:ring-2 focus-within:ring-crimson/20 ${
          large
            ? 'border-border-strong shadow-raised'
            : 'border-border shadow-card focus-within:shadow-raised'
        }`}
      >
        {/* Search icon */}
        <div
          className={`flex-shrink-0 text-coral ${large ? 'pl-4 pr-3 sm:pl-5' : 'pl-4'}`}
          aria-hidden="true"
        >
          {loading ? (
            <Loader2
              className={`animate-spin ${large ? 'h-6 w-6' : 'h-5 w-5'}`}
              aria-hidden="true"
            />
          ) : (
            <Search className={large ? 'h-6 w-6' : 'h-5 w-5'} aria-hidden="true" />
          )}
        </div>

        <input
          ref={inputRef}
          type="text"
          value={localQuery}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => localQuery.trim().length >= 2 && dispatch(setDropdownOpen(true))}
          placeholder={
            large
              ? 'Search a class, subject, job, college branch, skill...'
              : 'Search...'
          }
          aria-label="Search career paths"
          className={`w-full bg-transparent font-medium text-text-primary placeholder:text-text-muted focus:outline-none ${
            large ? 'py-5 pr-3 text-lg sm:text-xl' : 'py-3 pr-4 text-base'
          }`}
          id="main-search-input"
          autoComplete="off"
        />

        {localQuery && (
          <Tooltip label="Clear search" side="top">
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="mr-2 inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-white/[0.05] hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
        )}
      </div>

      <SearchDropdown onSelect={handleSelect} />
    </div>
  );
}
