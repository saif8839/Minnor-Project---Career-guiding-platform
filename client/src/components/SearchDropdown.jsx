import { useSelector, useDispatch } from 'react-redux';
import { useEffect, useRef } from 'react';
import { ChevronRight, Loader2, SearchX, Sparkles, TriangleAlert } from 'lucide-react';
import { searchNodes, setDropdownOpen } from '../store/slices/searchSlice';
import { CategoryBadge, CategoryIcon } from './Category';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import AiPrivacyNote from './AiPrivacyNote';
import { aiErrorDetail } from '../utils/aiErrors';

export default function SearchDropdown({ onSelect }) {
  const dispatch = useDispatch();
  const { results, dropdownOpen, loading, generating, generated, error, errorCode, query } =
    useSelector((s) => s.search);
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

  const trimmedQuery = query.trim();
  const canGenerate = trimmedQuery.length >= 2 && !loading && results.length < 3;

  const handleGenerate = () => {
    if (!canGenerate) return;
    dispatch(searchNodes({ query: trimmedQuery, generate: true }));
  };

  return (
    <Card
      ref={dropdownRef}
      variant="elevated"
      className="animate-fade-in-up absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden shadow-raised"
    >
      {loading && (
        <div className="flex items-center gap-3 p-4 text-text-secondary" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-coral" aria-hidden="true" />
          <span className="text-sm">
            {generating ? 'Exploring with AI...' : 'Searching saved paths...'}
          </span>
        </div>
      )}

      {!loading && error && results.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2 border-b border-warning/20 bg-warning/10 px-4 py-2.5 text-xs text-warning"
        >
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{aiErrorDetail(errorCode, error)} Saved matches are still shown below.</span>
        </div>
      )}

      {!loading && results.length === 0 && (
        <div className="p-6 text-center">
          <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-lg border border-border bg-surface text-text-muted">
            <SearchX className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-body-sm text-text-secondary">
            {error ? aiErrorDetail(errorCode, error) : 'No saved matches found. Try a different term or explore with AI.'}
          </p>
        </div>
      )}

      {!loading && results.length > 0 && (
        <div className="max-h-80 divide-y divide-border overflow-y-auto">
          {results.map((node) => (
            <button
              key={node._id}
              type="button"
              onClick={() => onSelect(node)}
              className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-[background-color] hover:bg-crimson/[0.06] focus-visible:bg-crimson/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coral"
              id={`search-result-${node._id}`}
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-surface text-coral">
                <CategoryIcon
                  node={node}
                  className="h-4 w-4"
                  emojiClassName="text-lg"
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-text-primary transition-colors group-hover:text-coral">
                    {node.label}
                  </span>
                  <CategoryBadge category={node.category} />
                  {(node.origin === 'search' || node.origin === 'expansion') && (
                    <Badge variant="coral">AI-suggested</Badge>
                  )}
                </div>
                {node.description && (
                  <p className="mt-0.5 truncate text-xs text-text-muted">{node.description}</p>
                )}
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-text-muted transition-colors group-hover:text-coral"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}

      {!loading && (
        <div className="border-t border-border px-4 py-2.5">
          <AiPrivacyNote />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border bg-surface-raised/60 px-4 py-2">
        <p className="text-xs text-text-muted">
          {results.length} result{results.length !== 1 ? 's' : ''}
          {generated ? ' · AI suggestions added' : ' · Click any to start your career tree'}
        </p>
        {canGenerate && (
          <Button
            type="button"
            variant="accent"
            size="xs"
            onClick={handleGenerate}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Explore with AI
          </Button>
        )}
      </div>
    </Card>
  );
}
