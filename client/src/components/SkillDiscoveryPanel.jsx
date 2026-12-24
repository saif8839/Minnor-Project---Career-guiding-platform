import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowUpRight, ChevronDown, ChevronUp, ShieldAlert, ShieldCheck, Sparkles, X,
} from 'lucide-react';
import Alert from './ui/Alert';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import AiPrivacyNote from './AiPrivacyNote';
import { aiErrorDetail, aiErrorTitle } from '../utils/aiErrors';
import { coverageLabel, groupByCoverage, isVerifiedStoredRelationship } from '../utils/skillDiscovery';
import { searchNodes, setQuery } from '../store/slices/searchSlice';
import {
  clearSkills, discoverSkillCareers, findStoredMatches, MAX_SELECTED_SKILLS, removeSkill,
} from '../store/slices/skillSetSlice';

function ChipList({ title, items = [], tone = 'neutral', note }) {
  if (!items.length) return null;
  return (
    <div className={`skill-group skill-group--${tone}`}>
      <h4>{title}</h4>
      <ul>
        {items.map((item, index) => {
          const label = typeof item === 'string' ? item : item.label;
          const key = typeof item === 'string' ? `${label}-${index}` : String(item._id);
          return <li key={key}>{label}</li>;
        })}
      </ul>
      {note && <p>{note}</p>}
    </div>
  );
}

function CoverageMeter({ coverage, potential = false }) {
  if (!coverage) return null;
  const label = coverageLabel(coverage);
  return (
    <span className={`skill-coverage skill-coverage--${coverage.level}`}
      aria-label={`Skill coverage: ${label}${potential ? ', potential' : ''}`}>
      <span className="skill-coverage__dots" aria-hidden="true">
        {Array.from({ length: coverage.total }, (_, index) => (
          <i key={index} className={index < coverage.matched ? 'is-filled' : ''} />
        ))}
      </span>
      <span>{label}{potential ? ' · potential' : ''}</span>
    </span>
  );
}

function CoverageGroups({ items, render }) {
  return groupByCoverage(items).map(group => (
    <div key={group.id} className="coverage-group">
      <h4 className="coverage-group__title">
        {group.title} <span className="coverage-group__count">{group.items.length}</span>
      </h4>
      <p className="coverage-group__hint">{group.description}</p>
      <div className="skill-results__list">{group.items.map(render)}</div>
    </div>
  ));
}

function MatchCard({ match, aiRanked = false }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <article className="skill-match">
      <header className="skill-match__head">
        <div className="skill-match__identity">
          <h4>{match.job.label}</h4>
          <p className="skill-match__badges">
            <Badge variant={match.relationship === 'stored-link' ? 'success' : 'warning'}>
              {match.relationship === 'stored-link' ? 'Direct stored link' : 'Label-based relevance'}
            </Badge>
            {aiRanked && <Badge variant="accent">AI-ranked</Badge>}
            {aiRanked && isVerifiedStoredRelationship(match) && (
              <Badge variant="success" icon={ShieldCheck}>Stored relationship verified</Badge>
            )}
          </p>
          <CoverageMeter coverage={match.coverage} />
        </div>
        <div className="skill-match__head-actions">
          <Link className="skill-match__open" to={`/tree?path=${match.job._id}`}>
            Open in explorer <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <button type="button" className="skill-match__toggle" aria-expanded={open} aria-controls={panelId}
            aria-label={`${open ? 'Collapse' : 'Expand'} details for ${match.job.label}`}
            onClick={() => setOpen(value => !value)}>
            {open ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>
      {open && (
        <div id={panelId} className="skill-match__body">
          {match.job.description && <p className="skill-match__description">{match.job.description}</p>}
          <ul className="skill-match__reasons">
            {match.reasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}
          </ul>
          <ChipList title="Matching skills (stored link)" items={match.exactMatchingSkills} tone="success" />
          <ChipList title="Related by shared label" items={match.labelMatchingSkills} tone="warning"
            note="The same skill name is stored under a different branch. This is label-based relevance, not a stored link from your selected skill." />
          <ChipList title="Additional skills to explore" items={match.additionalSkills} tone="neutral"
            note="Stored skills for this career that you have not selected. They are not confirmed professional requirements." />
        </div>
      )}
    </article>
  );
}

function NewCareerCard({ career, exploring, onExplore }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <article className="skill-match skill-match--ai">
      <header className="skill-match__head">
        <div className="skill-match__identity">
          <h4>{career.title}</h4>
          <p className="skill-match__badges">
            <Badge variant="warning" icon={ShieldAlert}>Unverified AI suggestion</Badge>
            <Badge variant="neutral">No stored relationship</Badge>
          </p>
          <CoverageMeter coverage={career.coverage} potential />
        </div>
        <div className="skill-match__head-actions">
          <button type="button" className="skill-match__toggle" aria-expanded={open} aria-controls={panelId}
            aria-label={`${open ? 'Collapse' : 'Expand'} details for ${career.title}`}
            onClick={() => setOpen(value => !value)}>
            {open ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>
      {open && (
        <div id={panelId} className="skill-match__body">
          <p className="skill-match__description">{career.summary}</p>
          <ul className="skill-match__reasons">
            {career.reasons.map((reason, index) => <li key={`${reason}-${index}`}>{reason}</li>)}
          </ul>
          <ChipList title="Potential skill relevance (not a stored relationship)" items={career.matchingSkills} tone="success"
            note="Based on selected skill labels only. No stored career record or graph edge exists for this suggestion." />
          <ChipList title="Additional skills to explore" items={career.additionalSkills} tone="neutral"
            note="Unverified ideas, not professional requirements. Regulated professions have separate licensing or registration requirements." />
          <Button variant="accent" size="sm" loading={exploring} onClick={() => onExplore(career.title)}>
            <Sparkles size={14} aria-hidden="true" /> Explore with AI
          </Button>
          <p className="skill-match__footnote">
            Opens the existing AI search. It does not link this idea to your selected skills in the tree.
          </p>
        </div>
      )}
    </article>
  );
}

export default function SkillDiscoveryPanel() {
  const dispatch = useDispatch();
  const { selected, stored, ai } = useSelector(state => state.skillSet);
  const searchLoading = useSelector(state => state.search.loading);
  const [open, setOpen] = useState(true);
  const ids = selected.map(skill => skill._id);

  function exploreWithAI(title) {
    dispatch(setQuery(title));
    dispatch(searchNodes({ query: title, generate: true }));
    window.requestAnimationFrame(() => document.getElementById('main-search-input')?.focus());
  }

  return (
    <Card className="skill-discovery" aria-labelledby="skill-discovery-title">
      <div className="skill-discovery__header">
        <div>
          <p className="workspace-kicker"><Sparkles size={15} /> Skill discovery</p>
          <h2 id="skill-discovery-title">Match careers to your skills</h2>
        </div>
        <button type="button" className="path-toggle" aria-expanded={open} aria-controls="skill-discovery-body"
          onClick={() => setOpen(value => !value)}>
          <span>{selected.length} / {MAX_SELECTED_SKILLS} selected</span>
          {open ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <div id="skill-discovery-body" className="skill-discovery__body">
          {selected.length > 0 ? (
            <>
              <ul className="skill-set-chips" aria-label="Selected skills">
                {selected.map(skill => (
                  <li key={skill._id}>
                    <span>{skill.label}</span>
                    <button type="button" aria-label={`Remove ${skill.label}`}
                      onClick={() => dispatch(removeSkill(skill._id))}>
                      <X size={13} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="skill-discovery__actions">
                <Button variant="secondary" size="sm" loading={stored.loading}
                  onClick={() => dispatch(findStoredMatches(ids))}>
                  Find stored matches
                </Button>
                <Button variant="accent" size="sm" loading={ai.loading}
                  onClick={() => dispatch(discoverSkillCareers(ids))}>
                  <Sparkles size={14} aria-hidden="true" /> Discover with AI
                </Button>
                <Button variant="ghost" size="sm" onClick={() => dispatch(clearSkills())}>Clear all</Button>
              </div>
            </>
          ) : (
            <p className="skill-discovery__empty">
              Select a skill in the graph or list, then choose “Add to skill set”. You can compare up to {MAX_SELECTED_SKILLS} skills from different branches.
            </p>
          )}
          <p className="skill-discovery__note">
            Skill overlap shows relevance only. It is not a professional qualification, licence or a guarantee of eligibility.
            Regulated professions have separate licensing or registration requirements.
            AI requests run only when you choose a discovery action.
          </p>
          <AiPrivacyNote className="mt-2" />
          {stored.error && <Alert variant="warning" title="Stored matches unavailable">{stored.error}</Alert>}
          {ai.error && (
            <Alert variant="warning" title={aiErrorTitle(ai.code, 'AI discovery unavailable')}>
              {aiErrorDetail(ai.code, ai.error)}
            </Alert>
          )}

          {stored.data && (
            <section className="skill-results" aria-labelledby="stored-results-title">
              <div className="skill-results__head">
                <h3 id="stored-results-title">Stored career matches</h3>
                <Badge variant="neutral">{stored.data.matches.length}</Badge>
              </div>
              {stored.data.matches.length > 0 ? (
                <CoverageGroups items={stored.data.matches}
                  render={match => <MatchCard key={match.job._id} match={match} />} />
              ) : <p>No stored career matches for this selection.</p>}
              {stored.data.unmatchedSkills?.length > 0 && (
                <p className="skill-results__note">
                  No direct stored career link for: {stored.data.unmatchedSkills.map(skill => skill.label).join(', ')}.
                  Label-based matches may still appear above.
                </p>
              )}
            </section>
          )}

          {ai.data && (
            <section className="skill-results" aria-labelledby="ai-results-title">
              <div className="skill-results__head">
                <h3 id="ai-results-title">AI career discovery</h3>
                <Badge variant="accent" icon={Sparkles}>Explicit AI request</Badge>
              </div>
              <h4 className="skill-results__subhead">Stored career matches · verified relationships</h4>
              {ai.data.storedMatches.length > 0 ? (
                <CoverageGroups items={ai.data.storedMatches}
                  render={match => <MatchCard key={match.job._id} match={match} aiRanked />} />
              ) : <p>No stored career was ranked for this selection.</p>}
              <h4 className="skill-results__subhead">New AI-suggested careers · unverified</h4>
              {ai.data.newCareers.length > 0 ? (
                <CoverageGroups items={ai.data.newCareers}
                  render={career => (
                    <NewCareerCard key={career.title} career={career}
                      exploring={searchLoading} onExplore={exploreWithAI} />
                  )} />
              ) : <p>No new career titles were suggested for this selection.</p>}
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
