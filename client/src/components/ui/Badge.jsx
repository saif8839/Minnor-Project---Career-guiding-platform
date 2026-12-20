const variants = {
  neutral: 'border-border bg-surface-raised text-text-secondary',
  accent: 'border-crimson/30 bg-crimson/10 text-coral',
  coral: 'border-coral/30 bg-coral/10 text-coral',
  success: 'border-success/30 bg-success/10 text-success',
  warning: 'border-warning/30 bg-warning/10 text-warning',
  danger: 'border-danger/30 bg-danger/10 text-danger',
  info: 'border-info/30 bg-info/10 text-info',
  outline: 'border-border-strong bg-transparent text-text-secondary',
};

const sizes = {
  sm: 'px-2 py-0.5 text-[10px]',
  md: 'px-2.5 py-1 text-[11px]',
};

export default function Badge({
  variant = 'neutral',
  size = 'sm',
  icon: Icon,
  className = '',
  children,
  ...props
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold uppercase leading-none tracking-[0.08em] ${
        variants[variant] ?? variants.neutral
      } ${sizes[size] ?? sizes.sm} ${className}`}
      {...props}
    >
      {Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
      {children}
    </span>
  );
}
