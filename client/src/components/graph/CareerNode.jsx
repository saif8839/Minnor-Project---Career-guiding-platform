import { Handle, Position } from '@xyflow/react';
import { CategoryIcon } from '../Category';
import { categoryLabel } from '../../utils/categoryLabel';
import { aiErrorDetail, aiErrorShort } from '../../utils/aiErrors';
import { isAiSuggested } from '../../utils/nodeDetail';
import { ChevronDown, ChevronRight, Loader2, RotateCw, Sparkles } from 'lucide-react';

export default function CareerNode({ data, type }) {
  const { node, selected, expanded, status, loaded, childCount, onExpand, onRetry, onGenerate } = data;
  const loading = status?.loading;
  const error = status?.error;
  const generating = status?.generating;
  const canGenerate = loaded && status?.canGenerate;
  const terminal = loaded && !childCount && !canGenerate && !generating && !status?.generationError;
  const label = error ? 'Retry loading' : expanded ? 'Collapse' : 'Expand';
  const generationTitle = status?.generationError
    ? aiErrorDetail(status?.generationCode, status.generationError)
    : childCount ? 'Discover additional options with AI' : 'Ask AI for next steps';
  return (
    <div className={`graph-node graph-node--${type} ${selected ? 'graph-node--selected' : ''} ${error ? 'graph-node--error' : ''} ${terminal ? 'graph-node--terminal' : ''}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <span className="graph-node__top">
        <span className="graph-node__category">
          <CategoryIcon node={node} className="h-4 w-4" emojiClassName="text-base" /> {categoryLabel(node.category) || 'Career'}
          {isAiSuggested(node) && <span className="graph-node__ai" title="AI-suggested career option">AI</span>}
        </span>
        {terminal ? <span className="graph-node__state">End</span> : (
          <button type="button" className="graph-node__toggle nodrag nopan"
            aria-label={`${label} ${node.label}`} aria-expanded={!!expanded && !error}
            title={error ? `Retry loading ${node.label}: ${error}` : `${label} ${node.label}`}
            disabled={loading || generating}
            onClick={event => { event.stopPropagation(); (error ? onRetry : onExpand)(String(node._id)); }}>
            {loading ? <Loader2 size={16} className="graph-node__spinner" /> : error ? <RotateCw size={16} />
              : expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
          </button>
        )}
      </span>
      <strong>{node.label}</strong>
      {node.description && <span className="graph-node__description">{node.description}</span>}
      {loading && <span className="graph-node__state" role="status">Loading options…</span>}
      {error && <span className="graph-node__state graph-node__state--error" role="alert" title={error}>Couldn’t load · Retry</span>}
      {canGenerate && (
        <button type="button" className="graph-node__suggest nodrag nopan" disabled={generating}
          title={generationTitle}
          onClick={event => { event.stopPropagation(); onGenerate(String(node._id)); }}>
          <Sparkles size={14} /> {status?.generationError ? 'Retry suggestions'
            : childCount ? 'Discover more options with AI' : 'Suggest next steps'}
        </button>
      )}
      {generating && <span className="graph-node__state" role="status">Finding suggestions…</span>}
      {status?.generationError && (
        <span className="graph-node__state graph-node__state--error" role="alert" title={generationTitle}>
          {aiErrorShort(status.generationCode, status.generationError)}
        </span>
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}
