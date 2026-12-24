import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronDown, ChevronUp,
  Clock3, Compass, FileText, GraduationCap, ListChecks, Route, RotateCcw,
  ShieldAlert, Sparkles, Target, Trash2, Users, Wrench,
} from 'lucide-react';
import {
  clearSummary, clearSummaryDeleteError, deleteSummary, fetchSummary, fetchSummaryById,
  fetchSummaryTranslation, LAST_SUMMARY_KEY, REPORT_TOKEN_PREFIX, setReportLanguage,
} from '../store/slices/summarySlice';
import { resetTree } from '../store/slices/treeSlice';
import AiPrivacyNote from '../components/AiPrivacyNote';
import PathSteps from '../components/PathSteps';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Dialog from '../components/ui/Dialog';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../components/ui/States';
import { buttonClasses } from '../utils/buttonClasses';
import { explorerPathForSummary } from '../utils/pathUrl';
import { aiErrorDetail, aiErrorTitle } from '../utils/aiErrors';
import { nextReportTab, REPORT_TABS } from '../utils/reportTabs';
import { REPORT_LANGUAGES, reportCopy } from '../utils/reportLanguage';
import { ENABLE_MENTORSHIP } from '../utils/featureFlags';
import './workspace.css';

const TAB_ICONS = { summary: FileText, skills: Wrench, roadmap: Route };

function readSessionToken(id) {
  try {
    return id ? sessionStorage.getItem(REPORT_TOKEN_PREFIX + id) : null;
  } catch {
    return null;
  }
}

function readHashToken(hash) {
  return new URLSearchParams(String(hash || '').replace(/^#/, '')).get('report');
}

function SkillGroup({ icon: Icon, title, items }) {
  if (!items.length) return null;
  return (
    <section className="report-skill-card" aria-labelledby={`skills-${title.replace(/\s+/g, '-').toLowerCase()}`}>
      <h3 id={`skills-${title.replace(/\s+/g, '-').toLowerCase()}`}><Icon size={16} aria-hidden="true" /> {title}</h3>
      <ul>{items.map(item => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}

function SummaryPanel({ report, copy }) {
  const summary = report.careerSummary ?? {};
  const overview = summary.overview ?? report.advice ?? '';
  const nextActions = summary.nextActions ?? [];
  const alternatives = summary.alternativeDirections ?? report.careerOutcomes ?? [];
  return (
    <article className="report-section" aria-labelledby="report-summary-heading">
      <h2 id="report-summary-heading">{copy.careerSummary}</h2>
      {overview
        ? <p className="report-overview">{overview}</p>
        : <p className="report-empty-section">{copy.noOverview}</p>}
      {nextActions.length > 0 && (
        <section className="report-subsection" aria-labelledby="report-actions-heading">
          <h3 id="report-actions-heading"><ListChecks size={17} aria-hidden="true" /> {copy.nextActions}</h3>
          <ul className="report-list">
            {nextActions.map(action => <li key={action}><CheckCircle2 size={15} aria-hidden="true" />{action}</li>)}
          </ul>
        </section>
      )}
      {alternatives.length > 0 && (
        <section className="report-subsection" aria-labelledby="report-alternatives-heading">
          <h3 id="report-alternatives-heading"><Compass size={17} aria-hidden="true" /> {copy.alternativeDirections}</h3>
          <ul className="report-list report-list--alternatives">
            {alternatives.map(direction => <li key={direction}><ArrowRight size={15} aria-hidden="true" />{direction}</li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

function SkillsPanel({ skills, copy }) {
  const groups = [
    { icon: Wrench, title: copy.technicalSkills, items: skills.technicalSkills ?? [] },
    { icon: Users, title: copy.transferableSkills, items: skills.transferableSkills ?? [] },
    { icon: Target, title: copy.learningPriorities, items: skills.learningPriorities ?? [] },
  ];
  if (!groups.some(group => group.items.length)) {
    return <p className="report-empty-section">{copy.regenerateForSkills}</p>;
  }
  return (
    <section className="report-section" aria-labelledby="report-skills-heading">
      <h2 id="report-skills-heading">{copy.essentialSkills}</h2>
      <div className="report-skill-groups">
        {groups.map(group => <SkillGroup key={group.title} {...group} />)}
      </div>
    </section>
  );
}

function RoadmapFacts({ step, copy }) {
  const facts = [
    { icon: Building2, label: copy.institutions, items: step.institutions ?? [] },
    { icon: FileText, label: copy.entranceExams, items: step.entranceExams ?? [] },
    { icon: CheckCircle2, label: copy.eligibility, items: step.eligibility ?? [] },
    { icon: GraduationCap, label: copy.qualifications, items: step.qualifications ?? [] },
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

function RoadmapPanel({ roadmap, copy }) {
  if (!roadmap.length) {
    return <p className="report-empty-section">{copy.regenerateForRoadmap}</p>;
  }
  return (
    <section className="report-section" aria-labelledby="report-roadmap-heading">
      <h2 id="report-roadmap-heading">{copy.roadmap}</h2>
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
              <RoadmapFacts step={step} copy={copy} />
              {step.verificationNotes?.length > 0 && (
                <div className="report-verify">
                  <ShieldAlert size={17} aria-hidden="true" />
                  <div>
                    <h4>{copy.verifyBefore}</h4>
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
  const location = useLocation();
  const { id } = useParams();
  const {
    data, loading, error, errorCode, requestedNodeIds, reportPath, language, translation,
    guestToken: storedGuestToken, deleting, deleteError,
  } = useSelector(s => s.summary);
  const isAuthenticated = useSelector(s => s.auth.isAuthenticated);
  const [activeTab, setActiveTab] = useState('summary');
  const [pathOpen, setPathOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const authInitialized = useSelector(s => s.auth.initialized);
  const tabRefs = useRef({});
  const requestedReport = useRef(null);
  const guestToken = storedGuestToken ?? readHashToken(location.hash) ?? readSessionToken(id);
  const retry = () => (id
    ? dispatch(fetchSummaryById({ summaryId: id, guestToken }))
    : dispatch(fetchSummary({ nodeIds: requestedNodeIds })));

  // Direct report navigation loads stored content only; it never regenerates.
  // Wait for the startup refresh to settle so an owned report request carries
  // the restored access token instead of being sent as an anonymous guest.
  useEffect(() => {
    if (!id || !authInitialized || requestedReport.current === id) return;
    if (String(data?.summaryId) === id) {
      requestedReport.current = id;
      return;
    }
    requestedReport.current = id;
    dispatch(fetchSummaryById({ summaryId: id, guestToken }));
  }, [id, authInitialized, data?.summaryId, guestToken, dispatch]);

  // Keep the report ID in the URL so refresh and sharing restore the report.
  // Guest capability tokens stay in the fragment, which is never sent to the server.
  useEffect(() => {
    if (!data?.summaryId) return;
    const desiredPath = `/summary/${data.summaryId}`;
    const desiredHash = data.guestToken ? `#report=${encodeURIComponent(data.guestToken)}` : '';
    if (location.pathname === desiredPath && (!desiredHash || location.hash === desiredHash)) return;
    navigate(`${desiredPath}${desiredHash}`, { replace: true });
  }, [data?.summaryId, data?.guestToken, location.pathname, location.hash, navigate]);

  // My Path compatibility: restore the last report when no report is in memory.
  useEffect(() => {
    if (id || data || loading) return;
    let last = null;
    try {
      last = localStorage.getItem(LAST_SUMMARY_KEY);
    } catch {
      // Storage may be unavailable; the empty state remains usable.
    }
    if (last) navigate(`/summary/${last}`, { replace: true });
  }, [id, data, loading, navigate]);

  useEffect(() => {
    if (!data?.summaryId) return;
    try {
      localStorage.setItem(LAST_SUMMARY_KEY, data.summaryId);
      if (data.guestToken) sessionStorage.setItem(REPORT_TOKEN_PREFIX + data.summaryId, data.guestToken);
      else sessionStorage.removeItem(REPORT_TOKEN_PREFIX + data.summaryId);
    } catch {
      // Storage failures do not affect the open report.
    }
  }, [data?.summaryId, data?.guestToken]);

  useEffect(() => {
    if (!id || errorCode !== 'SUMMARY_NOT_FOUND') return;
    try {
      localStorage.removeItem(LAST_SUMMARY_KEY);
    } catch {
      // Ignore storage failures.
    }
  }, [id, errorCode]);

  const waitingForAuth = !authInitialized && !data && !error;
  const cachedTranslation = translation.data &&
    String(translation.summaryId) === String(data?.summaryId) ? translation.data : null;
  const translated = language === 'hi' ? cachedTranslation : null;
  const displayLanguage = translated ? 'hi' : 'en';
  const copy = reportCopy(displayLanguage);
  const hindiCopy = reportCopy('hi');
  const view = translated ? { ...data, ...translated } : data;
  const legacyFormat = Boolean(data && (data.legacyFormat ||
    (!data.essentialSkills && !data.roadmap && !data.careerSummary)));
  const skills = view?.essentialSkills ?? {};
  const roadmap = Array.isArray(view?.roadmap) ? view.roadmap : [];

  const retryTranslation = () => {
    if (data?.summaryId) dispatch(fetchSummaryTranslation({ summaryId: data.summaryId, language: 'hi', guestToken }));
  };

  function chooseLanguage(nextLanguage) {
    dispatch(setReportLanguage(nextLanguage));
    if (nextLanguage === 'hi' && data?.summaryId && !cachedTranslation &&
      !translation.loading && !translation.error) {
      dispatch(fetchSummaryTranslation({ summaryId: data.summaryId, language: 'hi', guestToken }));
    }
  }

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

  function openDeleteDialog() {
    if (deleteError) dispatch(clearSummaryDeleteError());
    setDeleteOpen(true);
  }

  function closeDeleteDialog() {
    if (deleting) return;
    setDeleteOpen(false);
    if (deleteError) dispatch(clearSummaryDeleteError());
  }

  async function deleteReport() {
    if (!data?.summaryId || deleting) return;
    const result = await dispatch(deleteSummary({ summaryId: data.summaryId, guestToken }));
    if (deleteSummary.fulfilled.match(result)) {
      setDeleteOpen(false);
      navigate('/tree', { replace: true });
    }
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

        {!loading && !waitingForAuth && !data && (error ? (
          <ErrorState title="Your report couldn’t be generated" description={error}
            action={(id || requestedNodeIds?.length > 0) && <Button onClick={retry}>Retry summary</Button>} />
        ) : (
          <EmptyState icon={Route} title="Your roadmap starts in the explorer"
            description="Choose a pathway, then select Generate summary to see your report here."
            action={<Link className={buttonClasses()} to="/tree">Explore career options <ArrowRight size={16} /></Link>} />
        ))}

        {(loading || waitingForAuth || data) && (
          <div className="report-layout">
            <Card as="aside" className="path-panel report-path-panel" aria-labelledby="report-path">
              <div className="panel-heading">
                <Route size={19} aria-hidden="true" />
                <h2 id="report-path" lang={displayLanguage}>{copy.pathwayOverview}</h2>
                <button type="button" className="path-toggle report-path-toggle"
                  aria-expanded={pathOpen} aria-controls="report-path-steps"
                  onClick={() => setPathOpen(open => !open)}>
                  <span lang={displayLanguage}>{pathOpen ? copy.hideSteps : copy.showSteps}</span>
                  {pathOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
                </button>
              </div>
              <div id="report-path-steps" className={`report-path-steps${pathOpen ? ' is-open' : ''}`}>
                {reportPath?.length ? <PathSteps nodes={reportPath} /> : <p className="path-placeholder">{data?.pathLabel}</p>}
              </div>
              <div className="report-estimate">
                <p className="workspace-label" lang={displayLanguage}><Clock3 size={15} /> {copy.estimatedTimeline}</p>
                {view ? <p lang={displayLanguage}>{view.estimatedTimeline}</p> : <Skeleton className="mt-3 h-5 w-2/3" />}
              </div>
            </Card>

            <section className="report-content" aria-label="Roadmap guidance" lang={displayLanguage}>
              {data ? (
                <>
                  <div className="report-source">
                    <Badge size="md" variant={data.fallback ? 'warning' : 'accent'} icon={data.fallback ? BookOpen : Sparkles}>
                      {data.fallback ? copy.standardGuidance : copy.aiGenerated}
                    </Badge>
                    {!data.fallback && <Badge size="md" variant="warning" icon={ShieldAlert}>{copy.unverified}</Badge>}
                    <div className="report-language" role="group" aria-label={copy.languageLabel}>
                      {REPORT_LANGUAGES.map(item => (
                        <button key={item.id} type="button" lang={item.id}
                          aria-pressed={language === item.id}
                          onClick={() => chooseLanguage(item.id)}>
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {language === 'hi' && translation.loading && (
                    <p className="report-translation-status" role="status" lang="hi">{hindiCopy.translationLoading}</p>
                  )}
                  {language === 'hi' && translation.error && (
                    <Alert variant="warning" title={hindiCopy.translationErrorTitle} className="mb-5"
                      actions={<Button variant="secondary" size="sm" loading={translation.loading} onClick={retryTranslation}>
                        {hindiCopy.retryTranslation}
                      </Button>}>
                      <p lang="hi">{hindiCopy.translationErrorBody}</p>
                      <p className="report-translation-detail">{aiErrorDetail(translation.code, translation.error)}</p>
                    </Alert>
                  )}
                  <AiPrivacyNote className="mb-5" />
                  {data.fallback ? (
                    <Alert variant="warning" title={aiErrorTitle(data.fallback, 'AI guidance is unavailable')} className="mb-5"
                      actions={<Button id="retry-summary-btn" variant="secondary" size="sm" loading={loading} onClick={retry}>
                        {loading ? copy.retrying : copy.retrySummary}
                      </Button>}>
                      {aiErrorDetail(data.fallback, error || 'This report uses standard guidance for the steps you selected.')}
                    </Alert>
                  ) : (
                    <p className="report-source-note">{copy.aiNote}</p>
                  )}
                  {legacyFormat && (
                    <Alert variant="info" title={copy.cachedTitle} className="mb-5"
                      actions={<Button variant="secondary" size="sm" loading={loading} onClick={retry}>{copy.regenerate}</Button>}>
                      {copy.cachedBody}
                    </Alert>
                  )}
                  <div className="report-tabs">
                    <div className="report-tablist" role="tablist" aria-label={copy.tablist}>
                      {REPORT_TABS.map(tab => {
                        const Icon = TAB_ICONS[tab.id];
                        return (
                          <button key={tab.id} ref={element => { tabRefs.current[tab.id] = element; }}
                            id={`report-tab-${tab.id}`} type="button" role="tab" className="report-tab"
                            aria-selected={activeTab === tab.id} aria-controls={`report-panel-${tab.id}`}
                            tabIndex={activeTab === tab.id ? 0 : -1}
                            onClick={() => setActiveTab(tab.id)} onKeyDown={onTabKeyDown}>
                            <Icon size={16} aria-hidden="true" /> <span>{copy.tabs[tab.id]}</span>
                          </button>
                        );
                      })}
                    </div>
                    {REPORT_TABS.map(tab => (
                      <div key={tab.id} id={`report-panel-${tab.id}`} role="tabpanel" tabIndex={0}
                        aria-labelledby={`report-tab-${tab.id}`} hidden={activeTab !== tab.id}
                        className="report-tabpanel">
                        {tab.id === 'summary' && <SummaryPanel report={view} copy={copy} />}
                        {tab.id === 'skills' && <SkillsPanel skills={skills} copy={copy} />}
                        {tab.id === 'roadmap' && <RoadmapPanel roadmap={roadmap} copy={copy} />}
                      </div>
                    ))}
                  </div>
                  <div className="report-actions">
                    {ENABLE_MENTORSHIP && <Link className={buttonClasses()} to="/experts"><GraduationCap size={16} /> {copy.meetMentors}</Link>}
                    <Link className={buttonClasses({ variant: 'secondary' })} to={explorerPathForSummary(requestedNodeIds)}>{copy.continueExploring} <ArrowRight size={16} /></Link>
                    <Button variant="ghost" onClick={startOver}><RotateCcw size={15} /> {copy.startOver}</Button>
                    {data.summaryId && (isAuthenticated || guestToken) && (
                      <Button variant="danger" id="delete-report-btn" onClick={openDeleteDialog}>
                        <Trash2 size={15} aria-hidden="true" /> Delete report
                      </Button>
                    )}
                    <Link className={buttonClasses({ variant: 'ghost' })} to="/privacy">Privacy notice</Link>
                  </div>
                </>
              ) : (
                <div className="report-loading" role="status">
                  <p className="workspace-kicker"><FileText size={16} /> {copy.preparingReport}</p>
                  <h2>{copy.buildingRoadmap}</h2>
                  <SkeletonText lines={3} />
                  <Skeleton className="mt-8 h-16" />
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      <Dialog
        open={deleteOpen}
        onClose={closeDeleteDialog}
        size="sm"
        title="Delete this report?"
        description="This permanently removes the saved report and any Hindi translation."
        footer={
          <>
            <Button variant="secondary" onClick={closeDeleteDialog} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={deleteReport} loading={deleting} id="confirm-delete-report-btn">
              {!deleting && <Trash2 size={15} aria-hidden="true" />}
              {deleting ? 'Deleting report...' : 'Delete report'}
            </Button>
          </>
        }
      >
        {deleteError && (
          <Alert variant="danger" title="Report not deleted" className="mb-4">
            {deleteError}
          </Alert>
        )}
        <p className="text-body-sm text-text-secondary">
          Shared career-map nodes and the selected path are not deleted. This cannot be undone.
        </p>
        {guestToken && (
          <p className="mt-2 text-body-sm text-text-secondary">
            Anyone using the old guest link will lose access to this report.
          </p>
        )}
      </Dialog>
    </div>
  );
}
