import { useDispatch, useSelector } from 'react-redux';
import { ArrowRight, Check } from 'lucide-react';
import { addToPath, fetchChildren } from '../store/slices/treeSlice';
import { CategoryBadge, CategoryIcon } from './Category';
import { buttonClasses } from '../utils/buttonClasses';
import Card from './ui/Card';

export default function NodeCard({ node }) {
  const dispatch = useDispatch();
  const { selectedPath } = useSelector((s) => s.tree);
  const isSelected = selectedPath.some((n) => n._id === node._id);

  const handleChoose = () => {
    dispatch(addToPath(node));
    dispatch(fetchChildren(node._id));
  };

  const handleKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleChoose();
    }
  };

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      aria-label={`${isSelected ? 'Selected path' : 'Choose path'}: ${node.label}`}
      onClick={handleChoose}
      onKeyDown={handleKeyDown}
      className={`flex flex-col gap-3 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        isSelected ? 'border-crimson/65 ring-1 ring-crimson/25' : ''
      }`}
      id={`node-card-${node._id}`}
    >
      {/* Icon + category */}
      <div className="flex items-start justify-between">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-crimson/20 bg-crimson/10 text-coral">
          <CategoryIcon node={node} className="h-5 w-5" emojiClassName="text-2xl" />
        </div>
        <CategoryBadge category={node.category} />
      </div>

      {/* Title */}
      <div>
        <h3
          className={`font-display text-base font-semibold leading-tight transition-colors ${
            isSelected ? 'text-coral' : 'text-text-primary'
          }`}
        >
          {node.label}
        </h3>
        {node.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-text-secondary">
            {node.description}
          </p>
        )}
      </div>

      {/* Tags */}
      {node.tags && node.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {node.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[10px] text-text-secondary"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Action */}
      <span
        className={buttonClasses({
          variant: isSelected ? 'primary' : 'accent',
          size: 'md',
          className: 'mt-auto w-full',
        })}
        aria-hidden="true"
      >
        {isSelected ? (
          <>
            <Check className="h-4 w-4" />
            Selected
          </>
        ) : (
          <>
            Choose This
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </span>
    </Card>
  );
}
