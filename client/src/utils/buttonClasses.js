const variants = {
  primary:
    'btn-primary-surface text-white shadow-crimson hover:-translate-y-px hover:brightness-110 active:translate-y-0 active:brightness-95',
  secondary:
    'border border-border bg-surface-raised text-text-primary hover:-translate-y-px hover:border-border-strong hover:bg-surface-hover active:translate-y-0',
  ghost:
    'border border-transparent bg-transparent text-text-secondary hover:bg-white/[0.05] hover:text-text-primary',
  accent:
    'border border-coral/30 bg-coral/10 text-coral hover:border-coral/50 hover:bg-coral/15',
  danger:
    'border border-danger/30 bg-danger/10 text-danger hover:border-danger/50 hover:bg-danger/15',
};

const sizes = {
  xs: 'h-7 gap-1.5 rounded-md px-2.5 text-[11px]',
  sm: 'h-8 gap-1.5 rounded-sm px-3 text-xs',
  pill: 'h-8 gap-1.5 rounded-full px-3 text-xs',
  md: 'h-10 gap-2 rounded-md px-4 text-sm',
  lg: 'h-12 gap-2.5 rounded-lg px-6 text-base',
  icon: 'h-9 w-9 rounded-md',
  'icon-sm': 'h-8 w-8 rounded-sm',
};

export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return [
    'inline-flex shrink-0 items-center justify-center font-sans font-semibold leading-none transition-all duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:opacity-55',
    variants[variant] ?? variants.primary,
    sizes[size] ?? sizes.md,
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export default buttonClasses;
