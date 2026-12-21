import { lazy, Suspense, useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Compass, FileText, Flag, GitBranch, Route, Search, Sparkles } from 'lucide-react';
import { addToPath, fetchChildren, generateChildren } from '../store/slices/treeSlice';
import { fetchSummary } from '../store/slices/summarySlice';
import NodeCard from '../components/NodeCard';
import PathSteps from '../components/PathSteps';
import SearchBar from '../components/SearchBar';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import './workspace.css';

const CareerGraph = lazy(() => import('../components/graph/CareerGraph'));

export default function Tree() {
  const [view, setView] = useState('graph');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    selectedPath, rootNode, currentChildren, loading, error, canGenerate, generating, generationError,
  } = useSelector((s) => s.tree);
  const active = selectedPath.at(-1) ?? rootNode;
  const branchId = active?._id ?? 'root';

  // Returning from a report should resume the last selected branch, not its root.
  useEffect(() => {
    dispatch(fetchChildren(branchId));
  }, [branchId, rootNode, dispatch]);

  function summarise() {
    dispatch(fetchSummary({ nodeIds: selectedPath.map(node => node._id), path: selectedPath }));
    navigate('/summary');
  }

  function options() {
    if (loading) return (
      <div role="status">
        <p className="workspace-status">Loading career options…</p>
        <div className="option-grid"><SkeletonCard /><SkeletonCard /></div>
      </div>
    );
    if (error) return (
      <ErrorState title="Couldn’t load these options" description={error}
        action={<Button variant="secondary" onClick={() => dispatch(fetchChildren(branchId))}>Retry loading</Button>} />
    );
    if (currentChildren.length) return (
      <div className="option-grid">
        {currentChildren.map(node => (
          <NodeCard key={node._id} node={node} selected={selectedPath.some(step => step._id === node._id)}
            onChoose={option => dispatch(addToPath(option))} />
        ))}
      </div>
    );
    if (!active) return (
      <EmptyState icon={Search} title="Find your first step" description="Search for a class, subject, skill or career to begin exploring." />
    );
    if (canGenerate || generating || generationError) return (
      <Card className="workspace-callout">
        <p className="workspace-kicker"><Sparkles size={16} /> Suggested directions</p>
        <h3>No listed options after {active.label}</h3>
        <p>Ask AI to suggest possible next steps, or generate a summary of the path you already have.</p>
        {generationError && <Alert variant="warning" title="Suggestions unavailable">{generationError}</Alert>}
        <Button id="generate-children-btn" variant="accent" loading={generating}
          onClick={() => dispatch(generateChildren(active._id))}>
          {!generating && <Sparkles size={16} />}
          {generating ? 'Finding suggestions…' : generationError ? 'Retry AI suggestions' : 'Suggest next steps with AI'}
        </Button>
      </Card>
    );
    return <EmptyState icon={Flag} title="End of this branch" description={`There are no further options after ${active.label}. Generate a summary to review your pathway, or search for another starting point.`} />;
  }

  return (
    <div className="career-workspace">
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
        <div className="explorer-view-switch" role="group" aria-label="Explorer view">
          <button type="button" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>Graph</button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
        {view === 'graph' && (
          <>
            <p className="graph-instructions">Select a node to explore its stored options. Drag to pan, scroll or pinch to zoom.</p>
            <Suspense fallback={<p role="status" className="workspace-status">Loading career graph…</p>}>
              <CareerGraph />
            </Suspense>
          </>
        )}
        <div className={`explorer-layout ${view === 'graph' ? 'explorer-layout--graph' : ''}`}>
          <Card as="aside" className="path-panel" aria-labelledby="path-title">
            <div className="panel-heading"><Route size={19} /><h2 id="path-title">Selected path</h2></div>
            {selectedPath.length ? (
              <PathSteps nodes={selectedPath} />
            ) : (
              <p className="path-placeholder">Your steps will appear here as you explore.</p>
            )}
            <div className="path-submit">
              <Button id="summarise-path-btn" disabled={!selectedPath.length} className="w-full" onClick={summarise}>
                <FileText size={16} /> Generate summary
              </Button>
              <p>{selectedPath.length ? 'Review the timeline and guidance for these steps.' : 'Choose a starting point to generate a summary.'}</p>
            </div>
          </Card>
          {view === 'list' && <section className="option-region" aria-labelledby="options-title">
            <p className="workspace-kicker"><GitBranch size={15} /> Available options</p>
            <h2 id="options-title">{active ? <>After <span>{active.label}</span></> : 'Choose your starting point'}</h2>
            {options()}
          </section>}
        </div>
      </div>
    </div>
  );
}
