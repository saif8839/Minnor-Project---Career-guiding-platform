import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft, ArrowRight, BookOpen, Clock3, FileText, Flag, GraduationCap, Route, RotateCcw, Sparkles } from 'lucide-react';
import { clearSummary, fetchSummary } from '../store/slices/summarySlice';
import { resetTree } from '../store/slices/treeSlice';
import PathSteps from '../components/PathSteps';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import { buttonClasses } from '../utils/buttonClasses';
import { explorerPathForSummary } from '../utils/pathUrl';
import { aiErrorDetail, aiErrorTitle } from '../utils/aiErrors';
import './workspace.css';

export default function Summary() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { data, loading, error, requestedNodeIds, reportPath } = useSelector(s => s.summary);
  const retry = () => dispatch(fetchSummary({ nodeIds: requestedNodeIds }));

  function startOver() {
    dispatch(clearSummary());
    dispatch(resetTree());
    navigate('/');
  }

  return (
    <div className="career-workspace">
      <div className="workspace-shell">
        <Link className="workspace-back" to="/tree"><ArrowLeft size={15} /> Career explorer</Link>
        <header className="workspace-header">
          <p className="workspace-kicker"><FileText size={16} /> Path report</p>
          <h1>Your career roadmap</h1>
          <p>A closer look at your selected pathway, its timeline and where it could lead.</p>
        </header>

        {!loading && !data && (error ? (
          <ErrorState title="Your report couldn’t be generated" description={error}
            action={requestedNodeIds?.length > 0 && <Button onClick={retry}>Retry summary</Button>} />
        ) : (
          <EmptyState icon={Route} title="Your roadmap starts in the explorer"
            description="Choose a pathway, then select Generate summary to see your report here."
            action={<Link className={buttonClasses()} to="/tree">Explore career options <ArrowRight size={16} /></Link>} />
        ))}

        {(loading || data) && (
          <div className="report-layout">
            <Card as="aside" className="path-panel" aria-labelledby="report-path">
              <div className="panel-heading"><Route size={19} /><h2 id="report-path">Pathway overview</h2></div>
              {reportPath?.length ? <PathSteps nodes={reportPath} /> : <p className="path-placeholder">{data?.pathLabel}</p>}
              <div className="report-estimate">
                <p className="workspace-label"><Clock3 size={15} /> Estimated timeline</p>
                {data ? <p>{data.estimatedTimeline}</p> : <Skeleton className="mt-3 h-5 w-2/3" />}
              </div>
            </Card>

            <section className="report-content" aria-label="Roadmap guidance">
              {data ? (
                <>
                  <div className="report-source">
                    <Badge size="md" variant={data.fallback ? 'warning' : 'accent'} icon={data.fallback ? BookOpen : Sparkles}>
                      {data.fallback ? 'Standard guidance' : 'AI-generated guidance'}
                    </Badge>
                  </div>
                  {data.fallback && (
                    <Alert variant="warning" title={aiErrorTitle(data.fallback, 'AI guidance is unavailable')} className="mb-5"
                      actions={<Button id="retry-summary-btn" variant="secondary" size="sm" loading={loading} onClick={retry}>
                        {loading ? 'Retrying…' : 'Retry AI summary'}
                      </Button>}>
                      {aiErrorDetail(data.fallback, error || 'This report uses standard guidance for the steps you selected.')}
                    </Alert>
                  )}
                  <article className="report-guidance">
                    <h2>Guidance for your path</h2>
                    <p>{data.advice}</p>
                  </article>
                  {data.careerOutcomes?.length > 0 && (
                    <section className="report-outcomes">
                      <h2>Potential outcomes</h2>
                      <ul>
                        {data.careerOutcomes.map((outcome, i) => (
                          <li key={i}><Flag size={16} aria-hidden="true" />{outcome}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <div className="report-actions">
                    <Link className={buttonClasses()} to="/experts"><GraduationCap size={16} /> Meet the mentors</Link>
                    <Link className={buttonClasses({ variant: 'secondary' })} to={explorerPathForSummary(requestedNodeIds)}>Continue exploring <ArrowRight size={16} /></Link>
                    <Button variant="ghost" onClick={startOver}><RotateCcw size={15} /> Start over</Button>
                  </div>
                </>
              ) : (
                <div className="report-loading" role="status">
                  <p className="workspace-kicker"><FileText size={16} /> Preparing your report</p>
                  <h2>Building your roadmap…</h2>
                  <SkeletonText lines={3} />
                  <Skeleton className="mt-8 h-16" />
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
