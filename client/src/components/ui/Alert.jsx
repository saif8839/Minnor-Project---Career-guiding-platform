import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

const config = {
  info: { icon: Info, tone: 'border-info/25 bg-info/10 text-info' },
  success: { icon: CircleCheck, tone: 'border-success/25 bg-success/10 text-success' },
  warning: { icon: TriangleAlert, tone: 'border-warning/25 bg-warning/10 text-warning' },
  danger: { icon: CircleAlert, tone: 'border-danger/25 bg-danger/10 text-danger' },
};

export default function Alert({ variant = 'info', title, children, actions, className = '' }) {
  const { icon: Icon, tone } = config[variant] ?? config.info;

  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={`flex flex-col gap-3 rounded-lg border px-4 py-3 text-sm sm:flex-row sm:items-center ${tone} ${className}`}
    >
      <div className="flex flex-1 items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          {title && <p className="font-semibold">{title}</p>}
          {children && (
            <div className={`text-body-sm text-text-secondary ${title ? 'mt-0.5' : ''}`}>
              {children}
            </div>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
