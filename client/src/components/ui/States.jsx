import { Inbox, TriangleAlert } from 'lucide-react';
import Card from './Card';

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className = '',
  compact = false,
}) {
  return (
    <Card
      variant="outline"
      role="status"
      className={`border-dashed text-center ${compact ? 'p-6' : 'p-10'} ${className}`}
    >
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-border bg-surface-raised text-coral">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-h4 font-semibold text-text-primary">{title}</h3>
      {description && (
        <p className="mx-auto mt-2 max-w-md text-body-sm text-text-secondary">{description}</p>
      )}
      {action && (
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">{action}</div>
      )}
    </Card>
  );
}

export function ErrorState({
  icon: Icon = TriangleAlert,
  title = 'Something went wrong',
  description,
  action,
  className = '',
}) {
  return (
    <Card variant="danger" role="alert" className={`p-8 text-center ${className}`}>
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-danger/25 bg-danger/10 text-danger">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-h4 font-semibold text-text-primary">{title}</h3>
      {description && (
        <p className="mx-auto mt-2 max-w-md text-body-sm text-text-secondary">{description}</p>
      )}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </Card>
  );
}
