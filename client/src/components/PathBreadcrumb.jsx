import { useSelector } from 'react-redux';
import { ChevronRight } from 'lucide-react';
import { CategoryIcon } from './Category';
import Card from './ui/Card';

export default function PathBreadcrumb() {
  const { selectedPath } = useSelector((s) => s.tree);

  if (!selectedPath || selectedPath.length === 0) return null;

  return (
    <Card variant="glass" className="px-4 py-3">
      <p className="mb-2 text-eyebrow font-semibold uppercase text-text-muted">Your Path</p>
      <div className="flex flex-wrap items-center gap-2">
        {selectedPath.map((node, idx) => (
          <div key={node._id} className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-crimson/25 bg-crimson/10 px-3 py-1.5 text-coral">
              <CategoryIcon node={node} className="h-4 w-4" emojiClassName="text-sm" />
              <span className="text-sm font-semibold">{node.label}</span>
            </div>
            {idx < selectedPath.length - 1 && (
              <ChevronRight className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
            )}
          </div>
        ))}
        {selectedPath.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-surface-raised/50 px-3 py-1.5">
            <span className="text-xs text-text-muted">next step...</span>
          </div>
        )}
      </div>
    </Card>
  );
}
