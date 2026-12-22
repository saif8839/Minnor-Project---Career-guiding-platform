import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronDown, ChevronUp,
  Clock3, Compass, FileText, GraduationCap, ListChecks, Route, RotateCcw,
  ShieldAlert, Sparkles, Target, Users, Wrench,
} from 'lucide-react';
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
import { nextReportTab, REPORT_TABS } from '../utils/reportTabs';
import './workspace.css';

const TAB_ICONS = { summary: FileText, skills: Wrench, roadmap: Route };

function SkillGroup({ icon: Icon, title, items }) {
  if (!items.length) return null;
  return (
    <section className="report-skill-card" aria-labelledby={`skills-${title.replace(/\s+/g, '-').toLowerCase()}`}>
      <h3 id={`skills-${title.replace(/\s+/g, '-').toLowerCase()}`}><Icon size={16} aria-hidden="true" /> {title}</h3>
      <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}

function SummaryPanel({ report }) {
  const summary = report.careerSummary ?? {};
  const overview = summary.overview ?? report.advice ?? '';
  const nextActions = summary.nextActions ?? [];
  const alternatives = summary.alternativeDirections ?? report.careerOutcomes ?? [];
  return (
    <article className="report-section" aria-labelledby="report-summary-heading">
      <h2 id="report-summary-heading">Career summary</h2>
      {overview
        ? <p className="report-overview">{overview}</p>
        : <p className="report-empty-section">No summary text is available yet. Regenerate this report to add it.</p>}
      {nextActions.length > 0 && (
        <section className="report-subsection" aria-labelledby="report-actions-heading">
          <h3 id="report-actions-heading"><ListChecks size={17} aria-hidden="true" /> Practical next actions</h3>
          <ul className="report-list">
            {nextActions.map(action => <li key={action}><CheckCircle2 size={15} aria-hidden="true" />{action}</li>)}
          </ul>
        </section>
      )}
      {alternatives.length > 0 && (
        <section className="report-subsection" aria-labelledby="report-alternatives-heading">
          <h3 id="report-alternatives-heading"><Compass size={17} aria-hidden="true" /> Alternative directions</h3>
          <ul className="report-list report-list--alternatives">
            {alternatives.map(direction => <li key={direction}><ArrowRight size={15} aria-hidden="true" />{direction}</li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

function SkillsPanel({ skills }) {
  const groups = [
    { icon: Wrench, title: 'Technical skills', items: skills.technicalSkills ?? [] },
    { icon: Users, title: 'Transferable skills', items: skills.transferableSkills ?? [] },
    { icon: Target, title: 'Learning priorities', items: skills.learningPriorities ?? [] },
  ];
  if (!groups.some(group => group.items.length)) {
    return <p className="report-empty-section">Regenerate this report to add skills guidance.</p>;
  }
  return (
    <section className="report-section" aria-labelledby="report-skills-heading">
      <h2 id="report-skills-heading">Essential skills</h2>
      <div className="report-skill-groups">
        {groups.map(group => <SkillGroup key={group.title} {...group} />)}
      </div>
    </section>
  );
}

function RoadmapFacts({ step }) {
  const facts = [
    { icon: Building2, label: 'Institutions or programmes', items: step.institutions ?? [] },
    { icon: FileText, label: 'Entrance exams', items: step.entranceExams ?? [] },
    { icon: CheckCircle2, label: 'Eligibility', items: step.eligibility ?? [] },
    { icon: GraduationCap, label: 'Qualifications', items: step.qualifications ?? [] },
  ].filter(fact => fact.items.length);
  if (!facts.length) return null;
  return (
    <dl className="report-facts">
      {facts.map(({ icon: Icon, label, items }) => (
        <div key={label}>
          <dt><Icon size={14} aria-hidden="true" /> {label}</dt>
          <dd><ul>{items.map(item => <li key={item}>{item}</li>)}</ul></dd>
        </div>
      ))}
    </dl>
  );
}

function RoadmapPanel({ roadmap }) {
  if (!roadmap.length) {
    return <p className="report-empty-section">Regenerate this report to add a step-by-step roadmap.</p>;
  }
  return (
    <section className="report-section" aria-labelledby="report-roadmap-heading">
      <h2 id="report-roadmap-heading">Step-by-step career roadmap</h2>
      <ol className="report-roadmap">
        {roadmap.map((step, index) => (
          <li key={`${step.title}-${index}`} className="report-roadmap-step">
            <span className="report-roadmap-marker" aria-hidden="true">{index + 1}</span>
            <div className="report-roadmap-body">
              <header className="report-roadmap-head">
                <h3>{step.title}</h3>
                <Badge variant="accent">{step.stage}</Badge>
              </header>
              {step.milestones?.length > 0 && (
                <ul className="report-roadmap-list">
                  {step.milestones.map(milestone => <li key={milestone}>{milestone}</li>)}
                </ul>
              )}
              <RoadmapFacts step={step} />
              {step.verificationNotes?.length > 0 && (
                <div className="report-verify">
                  <ShieldAlert size={17} aria-hidden="true" />
                  <div>
                    <h4>Verify before relying on this</h4>
                    <ul>{step.verificationNotes.map(note => <li key={note}>{note}</li>)}</ul>
                  </div>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Summary() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { data, loading, error, requestedNodeIds, reportPath } = useSelector(s => s.summary);
  const [activeTab, setActiveTab] = useState('summary');
  const [pathOpen, setPathOpen] = useState(false);
  const tabRefs = useRef({});
  const retry = () => dispatch(fetchSummary({ nodeIds: requestedNodeIds }));

  const legacyFormat = Boolean(data && (data.legacyFormat ||
    (!data.essentialSkills && !data.roadmap && !data.careerSummary)));
  const skills = data?.essentialSkills ?? {};
  const roadmap = Array.isArray(data?.roadmap) ? data.roadmap : [];

  function onTabKeyDown(event) {
    const next = nextReportTab(activeTab, event.key);
    if (!next) return;
    event.preventDefault();
    setActiveTab(next);
    tabRefs.current[next]?.focus();
  }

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
            <Card as="aside" className="path-panel report-path-panel" aria-labelledby="report-path">
              <div className="panel-heading">
                <Route size={19} aria-hidden="true" />
                <h2 id="report-path">Pathway overview</h2>
                <button type="button" className="path-toggle report-path-toggle"
                  aria-expanded={pathOpen} aria-controls="report-path-steps"
                  onClick={() => setPathOpen(open => !open)}>
                  <span>{pathOpen ? 'Hide steps' : 'Show steps'}</span>
                  {pathOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
                </button>
              </div>
              <div id="report-path-steps" className={`report-path-steps${pathOpen ? ' is-open' : ''}`}>
                {reportPath?.length ? <PathSteps nodes={reportPath} /> : <p className="path-placeholder">{data?.pathLabel}</p>}
              </div>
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
                    {!data.fallback && <Badge size="md" variant="warning" icon={ShieldAlert}>Unverified</Badge>}
                  </div>
                  {data.fallback ? (
                    <Alert variant="warning" title={aiErrorTitle(data.fallback, 'AI guidance is unavailable')} className="mb-5"
                      actions={<Button id="retry-summary-btn" variant="secondary" size="sm" loading={loading} onClick={retry}>
                        {loading ? 'Retrying…' : 'Retry AI summary'}
                      </Button>}>
                      {aiErrorDetail(data.fallback, error || 'This report uses standard guidance for the steps you selected.')}
                    </Alert>
                  ) : (
                    <p className="report-source-note">
                      AI-generated guidance is unverified. Confirm institutions, exams, eligibility, fees and deadlines with official sources.
                    </p>
                  )}
                  {legacyFormat && (
                    <Alert variant="info" title="Cached report from an earlier format" className="mb-5"
                      actions={<Button variant="secondary" size="sm" loading={loading} onClick={retry}>Regenerate</Button>}>
                      The existing summary text is preserved safely, but the new skills and roadmap sections need a fresh generation.
                    </Alert>
                  )}
                  <div className="report-tabs">
                    <div className="report-tablist" role="tablist" aria-label="Report sections">
                      {REPORT_TABS.map(tab => {
                        const Icon = TAB_ICONS[tab.id];
                        return (
                          <button key={tab.id} ref={element => { tabRefs.current[tab.id] = element; }}
                            id={`report-tab-${tab.id}`} type="button" role="tab" className="report-tab"
                            aria-selected={activeTab === tab.id} aria-controls={`report-panel-${tab.id}`}
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            onClick={() => setActiveTab(tab.id)} onKeyDown={onTabKeyDown}>
                            <Icon size={16} aria-hidden="true" /> <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {REPORT_TABS.map(tab => (
                      <div key={tab.id} id={`report-panel-${tab.id}`} role="tabpanel" tabIndex={0}
                        aria-labelledby={`report-tab-${tab.id}`} hidden={activeTab !== tab.id}
                        className="report-tabpanel">
                        {tab.id === 'summary' && <SummaryPanel report={data} />}
                        {tab.id === 'skills' && <SkillsPanel skills={skills} />}
                        {tab.id === 'roadmap' && <RoadmapPanel roadmap={roadmap} />}
                      </div>
                    ))}
                  </div>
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
