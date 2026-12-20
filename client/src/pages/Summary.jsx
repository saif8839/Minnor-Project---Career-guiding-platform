import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardList,
  GraduationCap,
  Network,
  RotateCcw,
} from 'lucide-react';
import { clearSummary, fetchSummary } from '../store/slices/summarySlice';
import { resetTree } from '../store/slices/treeSlice';
import SummaryTimeline from '../components/SummaryTimeline';
import Alert from '../components/ui/Alert';
import AmbientGradient from '../components/ui/AmbientGradient';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { EmptyState, ErrorState } from '../components/ui/States';

export default function Summary() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { data, loading, error, requestedNodeIds } = useSelector((s) => s.summary);

  const handleReset = () => {
    dispatch(clearSummary());
    dispatch(resetTree());
    navigate('/');
  };

  return (
    <div className="grid-bg min-h-screen px-4 pb-16 pt-24 sm:px-6">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="relative mb-10">
          <AmbientGradient
            variant="burgundy"
            className="-left-24 -top-28 h-64 w-64 opacity-70"
          />
          <div className="relative">
            <div className="mb-2 flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/tree')}
                className="-ml-3"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Tree
              </Button>
            </div>
            <h1 className="mb-2 font-display text-h1 font-bold text-text-primary">
              Your Career <span className="text-gradient-crimson">Path Summary</span>
            </h1>
            <p className="text-body-sm text-text-secondary">
              Based on your selections, here is your personalised career roadmap.
            </p>
          </div>
        </div>

        {/* No data yet */}
        {!data && !loading && (
          error ? (
            <ErrorState
              title="Could not generate summary"
              description={error}
              action={
                <>
                  {requestedNodeIds?.length > 0 && (
                    <Button
                      type="button"
                      onClick={() => dispatch(fetchSummary({ nodeIds: requestedNodeIds }))}
                    >
                      Try Again
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => navigate('/tree')}>
                    <Network className="h-4 w-4" aria-hidden="true" />
                    Go to Career Tree
                  </Button>
                </>
              }
            />
          ) : (
            <EmptyState
              icon={ClipboardList}
              title="No Summary Yet"
              description='Go back to the Career Tree and select a path, then click "Summarise My Path".'
              action={
                <Button variant="secondary" onClick={() => navigate('/tree')}>
                  <Network className="h-4 w-4" aria-hidden="true" />
                  Go to Career Tree
                </Button>
              }
            />
          )
        )}

        {/* Summary content */}
        {(data || loading) && (
          <>
            {data?.fallback && (
              <Alert
                variant="warning"
                title="AI guidance is temporarily unavailable."
                className="mb-6"
                actions={
                  requestedNodeIds?.length > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => dispatch(fetchSummary({ nodeIds: requestedNodeIds }))}
                      disabled={loading}
                      id="retry-summary-btn"
                    >
                      Retry AI Summary
                    </Button>
                  )
                }
              >
                Showing a standard career summary for your selected path instead.
              </Alert>
            )}

            {/* Path label banner */}
            {data?.pathLabel && (
              <Card variant="glass" className="mb-8 p-5">
                <p className="mb-1 text-eyebrow font-semibold uppercase text-coral">
                  Chosen Path
                </p>
                <h2 className="font-display text-h4 font-bold leading-relaxed text-text-primary">
                  {data.pathLabel}
                </h2>
              </Card>
            )}

            <SummaryTimeline />

            {/* Actions */}
            {data && (
              <div className="mt-10 flex flex-col gap-4 border-t border-border pt-8 sm:flex-row">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => navigate('/tree')}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Explore More Paths
                </Button>
                <Button
                  variant="primary"
                  className="flex-1"
                  onClick={() => navigate('/experts')}
                >
                  <GraduationCap className="h-4 w-4" aria-hidden="true" />
                  Meet Mentor Experts
                </Button>
                <Button variant="ghost" className="flex-1" onClick={handleReset}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Start Over
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
