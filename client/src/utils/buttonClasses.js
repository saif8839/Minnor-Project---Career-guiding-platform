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
  xs: 'min-h-[min(1.75rem,14vw)] gap-1.5 rounded-md px-[min(0.625rem,3.5vw)] py-[min(0.25rem,2.5vw)] text-xs',
  sm: 'min-h-[min(2rem,15vw)] gap-1.5 rounded-sm px-[min(0.75rem,4vw)] py-[min(0.375rem,2vw)] text-xs',
  pill: 'min-h-[min(2rem,15vw)] gap-1.5 rounded-full px-[min(0.75rem,4vw)] py-[min(0.375rem,2vw)] text-xs',
  md: 'min-h-[min(2.5rem,13vw)] gap-2 rounded-md px-[min(1rem,5vw)] py-[min(0.625rem,3.5vw)] text-sm',
  lg: 'min-h-[min(3rem,15vw)] gap-2.5 rounded-lg px-[min(1.5rem,8vw)] py-[min(0.75rem,4vw)] text-base',
  icon: 'h-[min(2.25rem,11.25vw)] w-[min(2.25rem,11.25vw)] rounded-md',
  'icon-sm': 'h-[min(2rem,10vw)] w-[min(2rem,10vw)] rounded-sm',
};

export function buttonClasses({ variant = 'primary', size = 'md', className = '' } = {}) {
  return [
    'inline-flex shrink-0 items-center justify-center font-sans font-semibold leading-tight transition-all duration-200',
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
