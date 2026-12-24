import { ArrowLeft, ArrowUpRight, ChevronDown, ChevronRight, RotateCw, Sparkles } from 'lucide-react';
import { CategoryBadge, CategoryIcon } from './Category';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import Alert from './ui/Alert';
import AiPrivacyNote from './AiPrivacyNote';
import SkillSelectButton from './SkillSelectButton';
import { aiErrorDetail, aiErrorTitle } from '../utils/aiErrors';
import { branchViewState, isAiSuggested, storedNextSteps } from '../utils/nodeDetail';

export default function NodeDetailPanel({
  node, children = [], loaded = false, status, expanded = false, parent,
  onToggle, onBack, onSelectNext, onRetry, onGenerate,
}) {
  const next = storedNextSteps(node, children);
  const state = branchViewState(node, loaded, status, next);
  const canDiscoverMore = state === 'available' && (status?.canGenerate || status?.generating);
  const showGenerate = state === 'suggestible' || state === 'generating' || canDiscoverMore;
  return (
    <Card as="aside" className="node-detail-panel" aria-label="Selected career details">
      {!node ? (
        <p className="detail-placeholder">Select a node to see its stored details and available next steps.</p>
      ) : (
        <>
          <header className="detail-heading">
            <span className="detail-icon"><CategoryIcon node={node} /></span>
            <div className="detail-heading-copy">
              <div className="detail-badges">
                <CategoryBadge category={node.category} />
                {isAiSuggested(node) && <Badge variant="coral">AI-suggested</Badge>}
              </div>
              <h2>{node.label}</h2>
            </div>
          </header>
          {node.description ? <p className="detail-description">{node.description}</p>
            : <p className="detail-description">No stored description is available for this step.</p>}
          {Array.isArray(node.tags) && node.tags.length > 0 && (
            <ul className="detail-tags" aria-label="Stored tags">
              {node.tags.map((tag, index) => <li key={`${tag}-${index}`}>{tag}</li>)}
            </ul>
          )}
          <div className="detail-actions">
            {parent && (
              <Button variant="secondary" size="sm" onClick={onBack}>
                <ArrowLeft size={15} aria-hidden="true" /> Back to {parent.label}
              </Button>
            )}
            {state === 'error' ? (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                <RotateCw size={15} aria-hidden="true" /> Retry loading
              </Button>
            ) : (state !== 'terminal' || expanded) && (
              <Button variant="secondary" size="sm" onClick={onToggle}
                disabled={state === 'loading' || state === 'generating'}
                aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'} options for ${node.label}`}>
                {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                {expanded ? 'Collapse branch' : 'Expand branch'}
              </Button>
            )}
            <SkillSelectButton node={node} />
          </div>
          <section className="detail-next" aria-label="Available next steps">
            <h3>Next steps</h3>
            {state === 'loading' && <p role="status">Loading stored options…</p>}
            {state === 'error' && <Alert variant="warning" title="Options unavailable">{status.error}</Alert>}
            {state === 'unloaded' && <p>Expand this branch to load its stored options.</p>}
            {state === 'terminal' && <p>End of this stored branch.</p>}
            {(state === 'suggestible' || state === 'generating') && (
              <p>No stored next steps are available for this branch.</p>
            )}
            {next.length > 0 && (
              <ul className="detail-next-list">
                {next.map(child => (
                  <li key={child._id}>
                    <button type="button" onClick={() => onSelectNext(child)} aria-label={`Select ${child.label}`}>
                      <span>{child.label}{isAiSuggested(child) ? ' · AI-suggested' : ''}</span><ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {status?.generating && <p role="status">Finding suggestions…</p>}
            {status?.generationError && (
              <Alert variant="warning" title={aiErrorTitle(status.generationCode, 'Suggestions unavailable')}>
                {aiErrorDetail(status.generationCode, status.generationError)}
              </Alert>
            )}
            {showGenerate && (
              <Button variant="accent" size="sm" loading={state === 'generating' || status?.generating} onClick={onGenerate}>
                {(state !== 'generating' && !status?.generating) && <Sparkles size={15} aria-hidden="true" />}
                {status?.generating ? 'Finding suggestions…'
                  : status?.generationError ? 'Retry AI suggestions'
                    : next.length > 0 ? 'Discover more options with AI' : 'Suggest next steps with AI'}
              </Button>
            )}
            <AiPrivacyNote className="mt-2" />
          </section>
        </>
      )}
    </Card>
  );
}
