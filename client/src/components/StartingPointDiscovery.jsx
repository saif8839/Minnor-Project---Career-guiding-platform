import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Briefcase, ChevronDown, ChevronUp, Compass, GraduationCap,
  MapPin, RotateCw, School, Sparkles, Zap,
} from 'lucide-react';
import Alert from './ui/Alert';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import AiPrivacyNote from './AiPrivacyNote';
import { CategoryBadge, CategoryIcon } from './Category';
import { aiErrorDetail } from '../utils/aiErrors';
import { startingPointContext } from '../utils/startingPoint';
import {
  fetchInterests, fetchStartingPoints, selectCategory, selectInterest, setAiQuery,
  STARTING_CATEGORIES,
} from '../store/slices/exploreSlice';
import { searchNodes, setDropdownOpen, setQuery } from '../store/slices/searchSlice';

const CATEGORY_ICONS = {
  education: School,
  degrees: GraduationCap,
  subjects: BookOpen,
  skills: Zap,
  careers: Briefcase,
  interests: Compass,
};

function StartingCard({ item, onStart }) {
  return (
    <article className="starting-card">
      <div className="starting-card__meta">
        <CategoryIcon node={item} className="h-4 w-4" emojiClassName="text-base" />
        <CategoryBadge category={item.category} />
      </div>
      <strong>{item.label}</strong>
      <p className="starting-card__context">{startingPointContext(item)}</p>
      {item.matchedTerms?.length > 0 && (
        <p className="starting-card__matched">Matched: {item.matchedTerms.join(', ')}</p>
      )}
      {item.description && <p className="starting-card__description">{item.description}</p>}
      <Button variant="secondary" size="sm" onClick={() => onStart(item)}>
        Start here <ArrowRight size={14} aria-hidden="true" />
      </Button>
    </article>
  );
}

export default function StartingPointDiscovery() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    category, interest, items, page, total, hasMore, loading, error,
    interests, interestsLoading, interestsError, aiQuery,
  } = useSelector(state => state.explore);
  const search = useSelector(state => state.search);
  const rootNode = useSelector(state => state.tree.rootNode);
  const selectedPath = useSelector(state => state.tree.selectedPath);
  const [userOpen, setUserOpen] = useState(null);
  const [pendingStart, setPendingStart] = useState(null);
  const requested = useRef(false);
  const open = userOpen ?? !rootNode;

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    dispatch(fetchStartingPoints({ category: 'education', page: 1 }));
    dispatch(fetchInterests());
  }, [dispatch]);

  const activeInterest = interests.find(item => item.id === interest);
  const activeLabel = interest
    ? activeInterest?.label ?? 'Interest area'
    : STARTING_CATEGORIES.find(item => item.id === category)?.label ?? 'Education';
  const storedIds = new Set(items.map(item => String(item._id)));
  const aiActive = Boolean(aiQuery) && search.query.trim() === aiQuery;
  const aiItems = aiActive
    ? search.results.filter(node => node.origin === 'search' && !storedIds.has(String(node._id))).slice(0, 5)
    : [];

  function chooseCategory(id) {
    dispatch(selectCategory(id));
    if (id === 'interests') {
      if (!interests.length) dispatch(fetchInterests());
    } else {
      dispatch(fetchStartingPoints({ category: id, page: 1 }));
    }
  }

  function chooseInterest(id) {
    dispatch(selectInterest(id));
    dispatch(fetchStartingPoints({ interest: id, page: 1 }));
  }

  function showMore() {
    dispatch(fetchStartingPoints({
      category: interest ? undefined : category,
      interest: interest || undefined,
      page: page + 1,
      append: true,
    }));
  }

  async function discoverMore() {
    const query = interest ? `${activeLabel} career paths` : `${activeLabel} starting points`;
    dispatch(setQuery(query));
    dispatch(setAiQuery(query));
    await dispatch(searchNodes({ query, generate: true, supplement: true }));
    dispatch(setDropdownOpen(false));
  }

  function start(item) {
    setPendingStart(null);
    setUserOpen(false);
    navigate(`/tree?path=${item._id}`);
  }

  function requestStart(item) {
    if (rootNode && String(rootNode._id) !== String(item._id) && selectedPath.length > 0) {
      setPendingStart(item);
    } else {
      start(item);
    }
  }

  if (!open) {
    return (
      <Card className="starting-bar">
        <p><MapPin size={16} aria-hidden="true" /> Starting point:
          <strong>{rootNode?.label ?? 'None selected'}</strong></p>
        <Button variant="secondary" size="sm" onClick={() => setUserOpen(true)}>Change starting point</Button>
      </Card>
    );
  }

  return (
    <Card className="starting-discovery" aria-labelledby="starting-title">
      <div className="starting-discovery__header">
        <div>
          <p className="workspace-kicker"><Compass size={15} /> Start exploring</p>
          <h2 id="starting-title">Choose a starting point</h2>
        </div>
        <div className="starting-discovery__header-actions">
          {rootNode && <span className="starting-current">Current: {rootNode.label}</span>}
          <button type="button" className="path-toggle" aria-expanded={open}
            aria-controls="starting-discovery-body" onClick={() => setUserOpen(false)}>
            Hide <ChevronUp size={17} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id="starting-discovery-body" className="starting-discovery__body">
        <div className="starting-categories" role="group" aria-label="Starting point categories">
          {STARTING_CATEGORIES.map(item => {
            const Icon = CATEGORY_ICONS[item.id];
            return (
              <button key={item.id} type="button" aria-pressed={category === item.id}
                onClick={() => chooseCategory(item.id)}>
                <Icon size={16} aria-hidden="true" /> <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {category === 'interests' && (
          <div className="starting-interests">
            <p className="workspace-label">Interest areas</p>
            {interestsLoading && !interests.length && <p role="status">Loading interest areas…</p>}
            {interestsError && (
              <Alert variant="warning" title="Interest areas unavailable"
                actions={<Button variant="secondary" size="sm" onClick={() => dispatch(fetchInterests())}>
                  <RotateCw size={14} aria-hidden="true" /> Retry
                </Button>}>
                {interestsError}
              </Alert>
            )}
            {interests.length > 0 && (
              <div className="starting-interest-chips" role="group" aria-label="Interest areas">
                {interests.map(item => (
                  <button key={item.id} type="button" aria-pressed={interest === item.id}
                    onClick={() => chooseInterest(item.id)}>
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            <p className="starting-note">
              Interest areas are browsing aids, not professional qualifications or guarantees of eligibility.
            </p>
          </div>
        )}

        {pendingStart && (
          <div className="starting-confirm" role="alertdialog" aria-labelledby="starting-confirm-title"
            aria-describedby="starting-confirm-detail">
            <p id="starting-confirm-title"><strong>Change starting point?</strong></p>
            <p id="starting-confirm-detail">
              Starting from {pendingStart.label} will replace your current path
              ({selectedPath.length} {selectedPath.length === 1 ? 'step' : 'steps'}).
            </p>
            <div>
              <Button size="sm" onClick={() => start(pendingStart)}>Change starting point</Button>
              <Button variant="ghost" size="sm" onClick={() => setPendingStart(null)}>Keep current path</Button>
            </div>
          </div>
        )}

        {category !== 'interests' || interest ? (
          <section className="starting-results" aria-labelledby="starting-results-title">
            <div className="starting-results__head">
              <h3 id="starting-results-title">{activeLabel} starting points</h3>
              {!loading && <Badge variant="neutral">{total}</Badge>}
            </div>
            {loading && items.length === 0 && <p role="status">Loading stored starting points…</p>}
            {error && (
              <Alert variant="warning" title="Starting points unavailable"
                actions={<Button variant="secondary" size="sm" loading={loading}
                  onClick={() => dispatch(fetchStartingPoints({
                    category: interest ? undefined : category,
                    interest: interest || undefined,
                    page: 1,
                  }))}>
                  <RotateCw size={14} aria-hidden="true" /> Retry
                </Button>}>
                {error}
              </Alert>
            )}
            {!loading && !error && items.length === 0 && (
              <p className="starting-empty">No stored starting points match this filter. Try another category or interest.</p>
            )}
            {items.length > 0 && (
              <div className="starting-grid">
                {items.map(item => <StartingCard key={item._id} item={item} onStart={requestStart} />)}
              </div>
            )}
            {hasMore && (
              <Button variant="secondary" size="sm" loading={loading} onClick={showMore}>
                <ChevronDown size={15} aria-hidden="true" /> Show more
              </Button>
            )}
          </section>
        ) : (
          <p className="starting-empty">Choose an interest area to browse stored starting points.</p>
        )}

        <section className="starting-ai" aria-labelledby="starting-ai-title">
          <div className="starting-ai__head">
            <h3 id="starting-ai-title">Discover more with AI</h3>
            <Button variant="accent" size="sm" loading={search.loading}
              disabled={category === 'interests' && !interest}
              onClick={discoverMore}>
              <Sparkles size={14} aria-hidden="true" /> Discover more with AI
            </Button>
          </div>
          <p className="starting-note">
            AI suggestions supplement the stored results above. They are marked as suggestions and are never created automatically.
          </p>
          <AiPrivacyNote className="mt-2" />
          {aiActive && search.error && (
            <Alert variant="warning" title="AI discovery unavailable">
              {aiErrorDetail(search.errorCode, search.error)}
            </Alert>
          )}
          {aiActive && !search.loading && !search.error && aiItems.length === 0 && (
            <p className="starting-empty">
              No new AI suggestions were returned for this area. Stored results above are unchanged.
            </p>
          )}
          {aiItems.length > 0 && (
            <div className="starting-grid starting-grid--ai">
              {aiItems.map(item => (
                <article className="starting-card starting-card--ai" key={item._id}>
                  <div className="starting-card__meta">
                    <CategoryIcon node={item} className="h-4 w-4" emojiClassName="text-base" />
                    <CategoryBadge category={item.category} />
                    <Badge variant="coral">AI-suggested</Badge>
                  </div>
                  <strong>{item.label}</strong>
                  <p className="starting-card__context">AI-generated starting point · unverified</p>
                  {item.description && <p className="starting-card__description">{item.description}</p>}
                  <Button variant="secondary" size="sm" onClick={() => requestStart(item)}>
                    Start here <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </Card>
  );
}
