import { ArrowUpRight, Check } from 'lucide-react';
import { CategoryBadge, CategoryIcon } from './Category';
import Card from './ui/Card';

export default function NodeCard({ node, selected, onChoose }) {
  return (
    <Card as="button" interactive type="button" className="career-option"
      id={`node-card-${node._id}`} aria-labelledby={`option-title-${node._id}`}
      aria-pressed={selected} onClick={() => onChoose(node)}>
      <span className="option-meta">
        <span className="workspace-icon"><CategoryIcon node={node} /></span>
        <CategoryBadge category={node.category} />
      </span>
      <strong id={`option-title-${node._id}`}>{node.label}</strong>
      {node.description && <span className="option-description">{node.description}</span>}
      {node.tags?.length > 0 && (
        <span className="option-tags">
          {node.tags.slice(0, 3).map(tag => <span key={tag}>{tag}</span>)}
        </span>
      )}
      <span className="option-action">
        {selected ? <>Selected <Check size={16} /></> : <>Explore this option <ArrowUpRight size={16} /></>}
      </span>
    </Card>
  );
}
