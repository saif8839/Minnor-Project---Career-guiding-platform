import { useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Compass, Sparkles, Target } from 'lucide-react';
import { fetchChildren, generateChildren } from '../store/slices/treeSlice';
import { fetchSummary } from '../store/slices/summarySlice';
import NodeCard from '../components/NodeCard';
import PathBreadcrumb from '../components/PathBreadcrumb';
import SearchBar from '../components/SearchBar';
import Alert from '../components/ui/Alert';
import AmbientGradient from '../components/ui/AmbientGradient';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { SkeletonCard } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';

export default function Tree() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const {
    rootNode,
    selectedPath,
    currentChildren,
    loading,
    error,
    canGenerate,
    generating,
    generationError,
  } = useSelector((s) => s.tree);

  // On mount: if rootNode exists load its children, else load root-level nodes
  useEffect(() => {
    if (rootNode) {
      dispatch(fetchChildren(rootNode._id));
    } else {
      // Load all root nodes (parentId = null) from /api/nodes
      dispatch(fetchChildren('root')).catch(() => {
        // If /api/nodes/root fails, we show empty state
      });
    }
  }, [rootNode, dispatch]);

  const handleSummarise = () => {
    const nodeIds = selectedPath.map((n) => n._id);
    if (nodeIds.length === 0) return;
    dispatch(fetchSummary({ nodeIds }));
    navigate('/summary');
  };

  // Active node is last in path
  const activeNode = selectedPath[selectedPath.length - 1];

  const handleGenerate = () => {
    if (!activeNode || generating) return;
    dispatch(generateChildren(activeNode._id));
  };

  const handleRetryChildren = () => {
    dispatch(fetchChildren(activeNode ? activeNode._id : 'root'));
  };

  return (
    <div className="grid-bg min-h-screen px-4 pb-28 pt-20 sm:px-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="relative mb-8">
          <AmbientGradient
            variant="burgundy"
            className="-left-20 -top-28 h-64 w-64 opacity-70"
          />
          <div className="relative">
            <p className="mb-2 text-eyebrow font-semibold uppercase text-coral">Career Tree</p>
            <h1 className="font-display text-h1 font-bold text-text-primary">
              {rootNode ? (
                <>
                  <span className="text-text-secondary">Exploring from</span>{' '}
                  <span className="text-gradient-crimson">{rootNode.label}</span>
                </>
              ) : (
                'Choose Your Starting Point'
              )}
            </h1>
          </div>
        </div>

        {/* Search to change root */}
        <div className="mb-8">
          <SearchBar />
        </div>

        {/* Breadcrumb */}
        {selectedPath.length > 0 && (
          <div className="mb-8">
            <PathBreadcrumb />
          </div>
        )}

        {/* Current level label */}
        {activeNode && (
          <div className="mb-5 flex items-center gap-3">
            <div className="h-6 w-px bg-coral/50" />
            <div>
              <p className="text-xs font-medium text-text-muted">Showing paths after</p>
              <p className="text-sm font-semibold text-coral">{activeNode.label}</p>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            role="status"
            aria-label="Loading career paths"
          >
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <ErrorState
            title="Couldn't load career paths"
            description={error}
            action={<Button onClick={handleRetryChildren}>Try Again</Button>}
          />
        )}

        {/* No stored children: offer explicit AI generation or show terminal state */}
        {!loading && !error && currentChildren.length === 0 && selectedPath.length > 0 && (
          canGenerate || generating || generationError ? (
            <Card variant="outline" className="border-dashed p-10 text-center">
              <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-border bg-surface-raised text-coral">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-display text-h4 font-semibold text-text-primary">
                No Saved Next Steps Yet
              </h3>
              <p className="mx-auto mt-2 max-w-md text-body-sm text-text-secondary">
                The saved career tree ends at{' '}
                <span className="font-semibold text-coral">{activeNode?.label}</span>. You can
                ask AI for suggested next steps or summarise your path now.
              </p>
              {generationError && (
                <Alert
                  variant="warning"
                  title="AI suggestions are unavailable right now"
                  className="mx-auto mt-5 max-w-xl text-left"
                >
                  {generationError}
                </Alert>
              )}
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                {canGenerate && (
                  <Button
                    type="button"
                    onClick={handleGenerate}
                    disabled={generating}
                    loading={generating}
                    id="generate-children-btn"
                  >
                    {!generating && <Sparkles className="h-4 w-4" aria-hidden="true" />}
                    {generating
                      ? 'Generating suggestions...'
                      : generationError
                        ? 'Retry AI Suggestions'
                        : 'Suggest Next Steps with AI'}
                  </Button>
                )}
                <Button type="button" variant="accent" onClick={handleSummarise}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Summarise My Path
                </Button>
              </div>
            </Card>
          ) : (
            <EmptyState
              icon={Target}
              title="You've reached the end of this path"
              description={
                <>
                  <span className="font-semibold text-coral">{activeNode?.label}</span> is a
                  final node on this career path. Click &ldquo;Summarise My Path&rdquo; to get
                  your personalised career report.
                </>
              }
              action={
                <Button variant="accent" onClick={handleSummarise}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Summarise My Path
                </Button>
              }
            />
          )
        )}

        {/* Empty start state */}
        {!loading && !rootNode && currentChildren.length === 0 && (
          <EmptyState
            icon={Compass}
            title="Search to Begin"
            description="Use the search bar above to find your starting point — a class, subject, skill or job role."
          />
        )}

        {/* Node cards grid */}
        {!loading && currentChildren.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {currentChildren.map((node, idx) => (
              <div
                key={node._id}
                className="animate-fade-in-up"
                style={{ animationDelay: `${idx * 0.06}s` }}
              >
                <NodeCard node={node} />
              </div>
            ))}
          </div>
        )}

        {/* Path depth indicator */}
        {selectedPath.length > 1 && (
          <div className="mt-8 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-text-muted">
              depth {selectedPath.length} / select a node to go deeper
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
        )}
      </div>

      {/* Floating Summarise button */}
      {selectedPath.length >= 2 && (
        <div className="fixed bottom-6 right-6 z-40">
          <Button onClick={handleSummarise} size="lg" id="summarise-path-btn">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Summarise My Path
          </Button>
        </div>
      )}
    </div>
  );
}
