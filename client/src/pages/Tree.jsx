import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Compass, Flag, GitBranch, Search, Sparkles } from 'lucide-react';
import { addToPath, chooseGraphNode, clearRestore, fetchChildren, generateChildren, resetTree, restorePath, selectPathStep, toggleBranchAndLoad } from '../store/slices/treeSlice';
import { validSelectedPath } from '../store/graphPath';
import { parsePathParam, serializePathParam, shouldRestorePath } from '../utils/pathUrl';
import { shouldAutoLoadBranch } from '../utils/treeAutoLoad';
import { fetchSummary } from '../store/slices/summarySlice';
import NodeCard from '../components/NodeCard';
import PathPanel from '../components/PathPanel';
import NodeDetailPanel from '../components/NodeDetailPanel';
import SearchBar from '../components/SearchBar';
import SkillDiscoveryPanel from '../components/SkillDiscoveryPanel';
import StartingPointDiscovery from '../components/StartingPointDiscovery';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import { aiErrorDetail, aiErrorTitle } from '../utils/aiErrors';
import './workspace.css';

const CareerGraph = lazy(() => import('../components/graph/CareerGraph'));

export default function Tree() {
  const [view, setView] = useState('graph');
  const [graphViewport, setGraphViewport] = useState(null);
  const [pathOpen, setPathOpen] = useState(() =>
    typeof window === 'undefined' || window.matchMedia('(min-width: 64rem)').matches);
  const [searchParams, setSearchParams] = useSearchParams();
  const pathParam = searchParams.get('path');
  const pathIssue = useMemo(() => {
    const { error } = parsePathParam(pathParam);
    return error ? { param: pathParam, ...error } : null;
  }, [pathParam]);
  const lastWritten = useRef(null);
  const requested = useRef(null);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    selectedPath, rootNode, graphChildren, graphNodes, branches, expanded, restore,
  } = useSelector((s) => s.tree);
  const active = selectedPath.at(-1) ?? rootNode;
  const branchId = active?._id ?? 'root';
  const children = graphChildren[branchId] ?? [];
  const status = branches[branchId];
  const parent = selectedPath.at(-2) ?? null;
  const loaded = Object.hasOwn(graphChildren, branchId);
  const path = validSelectedPath(selectedPath, rootNode?._id, graphNodes);

  // Restore a shared path once, unless this explorer wrote the current URL.
  useEffect(() => {
    if (!pathParam) {
      requested.current = null;
      if (restore.error || restore.ids.length) dispatch(clearRestore());
      return;
    }
    if (pathIssue || !shouldRestorePath(pathParam, lastWritten.current) || requested.current === pathParam) return;
    const { ids } = parsePathParam(pathParam);
    requested.current = pathParam;
    dispatch(restorePath(ids));
  }, [pathParam, pathIssue, dispatch, restore.error, restore.ids.length]);

  // Keep the URL in step with selection and backtracking without a history entry.
  useEffect(() => {
    const desired = selectedPath.length ? serializePathParam(selectedPath.map(node => node._id)) : null;
    const restored = !restore.loading && !restore.error && desired === pathParam;
    const blocked = pathParam && !lastWritten.current && !restored &&
      (requested.current === pathParam || restore.loading || restore.error || pathIssue?.param === pathParam);
    if (blocked) return;
    if (desired === pathParam) {
      lastWritten.current = pathParam;
      return;
    }
    lastWritten.current = desired;
    requested.current = desired;
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (desired) next.set('path', desired);
      else next.delete('path');
      return next;
    }, { replace: true });
  }, [selectedPath, pathParam, pathIssue, restore.loading, restore.error, setSearchParams]);

  // Returning from a report should resume the last selected branch, not its root.
  // In List view, single-node starting paths and restored paths also load the
  // active branch's stored children (never AI generation) through the cached,
  // deduplicated fetch action.
  useEffect(() => {
    const pathRestorePending = Boolean(
      pathParam && !pathIssue && !restore.error &&
      (restore.loading || shouldRestorePath(pathParam, lastWritten.current)),
    );
    if (!shouldAutoLoadBranch({
      view, branchId, graphChildren, branches,
      pathRestorePending,
      restoreError: Boolean(restore.error),
    })) return;
    dispatch(fetchChildren(branchId));
  }, [branchId, view, dispatch, pathParam, restore.loading, restore.error, restore.ids.length,
    graphChildren, branches, pathIssue, lastWritten]);

  function clearSharedPath() {
    requested.current = pathParam;
    lastWritten.current = null;
    dispatch(clearRestore());
    dispatch(resetTree());
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('path');
      return next;
    }, { replace: true });
  }

  function retrySharedPath() {
    if (!restore.ids.length) return;
    requested.current = serializePathParam(restore.ids);
    dispatch(restorePath(restore.ids));
  }

  function summarise() {
    if (!path.length) return;
    dispatch(fetchSummary({ nodeIds: path.map(node => node._id), path }));
    navigate('/summary');
  }

  function selectNext(node) {
    if (!expanded[branchId]) dispatch(toggleBranchAndLoad(branchId));
    dispatch(chooseGraphNode(node));
  }

  const pathPanel = (
    <PathPanel nodes={selectedPath} canSummarise={!!path.length} open={pathOpen}
      shareIds={selectedPath.map(node => node._id)}
      onToggle={() => setPathOpen(value => !value)}
      onSelect={id => dispatch(selectPathStep(id))} onSummarise={summarise} />
  );

  function options() {
    if (status?.loading) return (
      <div role="status">
        <p className="workspace-status">Loading career options…</p>
        <div className="option-grid"><SkeletonCard /><SkeletonCard /></div>
      </div>
    );
    if (status?.error) return (
      <ErrorState title="Couldn’t load these options" description={status.error}
        action={<Button variant="secondary" onClick={() => dispatch(fetchChildren(branchId))}>Retry loading</Button>} />
    );
    if (children.length) return (
      <>
        <div className="option-grid">
          {children.map(node => (
            <NodeCard key={node._id} node={node} selected={selectedPath.some(step => step._id === node._id)}
              onChoose={option => dispatch(addToPath(option))} />
          ))}
        </div>
        {active && (status?.canGenerate || status?.generating || status?.generationError) && (
          <Card className="workspace-callout workspace-callout--supplemental">
            <p className="workspace-kicker"><Sparkles size={16} /> More directions</p>
            <p>Existing options stay available. Ask AI for additional, different next steps after {active.label}.</p>
            {status.generationError && (
              <Alert variant="warning" title={aiErrorTitle(status.generationCode, 'Suggestions unavailable')}>
                {aiErrorDetail(status.generationCode, status.generationError)}
              </Alert>
            )}
            <Button id="generate-children-btn" variant="accent" loading={status.generating}
              onClick={() => dispatch(generateChildren(active._id))}>
              {!status.generating && <Sparkles size={16} />}
              {status.generating ? 'Finding suggestions…'
                : status.generationError ? 'Retry AI suggestions' : 'Discover more options with AI'}
            </Button>
          </Card>
        )}
      </>
    );
    if (!active) return (
      <EmptyState icon={Search} title="Find your first step" description="Search for a class, subject, skill or career to begin exploring." />
    );
    if (status?.canGenerate || status?.generating || status?.generationError) return (
      <Card className="workspace-callout">
        <p className="workspace-kicker"><Sparkles size={16} /> Suggested directions</p>
        <h3>No listed options after {active.label}</h3>
        <p>Ask AI to suggest possible next steps, or generate a summary of the path you already have.</p>
        {status.generationError && (
          <Alert variant="warning" title={aiErrorTitle(status.generationCode, 'Suggestions unavailable')}>
            {aiErrorDetail(status.generationCode, status.generationError)}
          </Alert>
        )}
        <Button id="generate-children-btn" variant="accent" loading={status.generating}
          onClick={() => dispatch(generateChildren(active._id))}>
          {!status.generating && <Sparkles size={16} />}
          {status.generating ? 'Finding suggestions…' : status.generationError ? 'Retry AI suggestions' : 'Suggest next steps with AI'}
        </Button>
      </Card>
    );
    return <EmptyState icon={Flag} title="End of this branch" description={`There are no further options after ${active.label}. Generate a summary to review your pathway, or search for another starting point.`} />;
  }

  return (
    <div className="career-workspace career-workspace--explorer">
      <div className="workspace-shell">
        <header className="workspace-header explorer-header">
          <div>
            <p className="workspace-kicker"><Compass size={17} /> Exploration workspace</p>
            <h1>Career explorer</h1>
            <p>Choose a starting point and follow the options that interest you.</p>
          </div>
          <div className="workspace-search">
            <label className="workspace-label" htmlFor="main-search-input">Search for a starting point</label>
            <SearchBar />
          </div>
        </header>
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {restore.loading ? 'Loading shared path.'
            : pathIssue || restore.error ? 'The shared path could not be opened.'
              : active ? `Selected ${active.label}, step ${selectedPath.length}.` : 'No career step selected.'}
        </p>
        <div className="explorer-view-switch" role="group" aria-label="Explorer view">
          <button type="button" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>Graph</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
        <StartingPointDiscovery />
        {(pathIssue || restore.error) && (
          <Alert variant="warning" className="mb-4"
            title={pathIssue ? 'This shared path is invalid' : 'The shared path could not be loaded'}
            actions={<>
              {restore.error && restore.code === 'PATH_FETCH_FAILED' && (
                <Button variant="secondary" size="sm" onClick={retrySharedPath}>Retry loading</Button>
              )}
              <Button variant="ghost" size="sm" onClick={clearSharedPath}>Clear path</Button>
            </>}>
            {pathIssue?.message || restore.error}
          </Alert>
        )}
        {view === 'graph' ? (
          <div className="graph-workspace">
            <section className="graph-stage" aria-label="Career graph workspace">
              <p className="graph-instructions">Select a node to follow its path; use its arrow to expand options. Drag to pan, scroll or pinch to zoom.</p>
              {!rootNode && branches.root?.error && <Alert variant="warning" title="Couldn’t load starting points">
                {branches.root.error} <Button variant="secondary" onClick={() => dispatch(fetchChildren('root'))}>Retry loading</Button>
              </Alert>}
              <Suspense fallback={<p role="status" className="workspace-status">Loading career graph…</p>}>
                <CareerGraph savedViewport={graphViewport} onSaveViewport={setGraphViewport} />
              </Suspense>
              <SkillDiscoveryPanel />
            </section>
            {pathPanel}
            <NodeDetailPanel node={selectedPath.at(-1) ?? null} children={children} loaded={loaded} status={status}
              expanded={!!expanded[branchId]} parent={parent}
              onToggle={() => dispatch(toggleBranchAndLoad(branchId))}
              onBack={() => dispatch(selectPathStep(parent._id))}
              onSelectNext={selectNext}
              onRetry={() => dispatch(fetchChildren(branchId))}
              onGenerate={() => dispatch(generateChildren(branchId))} />
          </div>
        ) : (
          <div className="explorer-layout">
            {pathPanel}
            <section className="option-region" aria-labelledby="options-title">
              <p className="workspace-kicker"><GitBranch size={15} /> Available options</p>
              <h2 id="options-title">{active ? <>After <span>{active.label}</span></> : 'Choose your starting point'}</h2>
              {options()}
              <SkillDiscoveryPanel />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
