import { forwardRef } from 'react';

const variants = {
  surface: 'border-border bg-surface shadow-card',
  elevated: 'border-border bg-surface-raised shadow-raised',
  glass: 'border-white/[0.07] bg-surface/70 shadow-card backdrop-blur-xl',
  outline: 'border-border bg-transparent',
  danger: 'border-danger/25 bg-transparent',
};

export const Card = forwardRef(function Card(
  { as: Component = 'div', variant = 'surface', interactive = false, className = '', ...props },
  ref,
) {
  return (
    <Component
      ref={ref}
      className={`rounded-xl border transition-[border-color,box-shadow,transform,background-color] duration-200 ${
        variants[variant] ?? variants.surface
      } ${
        interactive
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-crimson/45 hover:shadow-raised'
          : ''
      } ${className}`}
      {...props}
    />
  );
});

export function CardHeader({ className = '', ...props }) {
  return <div className={`mb-4 ${className}`} {...props} />;
}

export function CardTitle({ as: Component = 'h3', className = '', ...props }) {
  return (
    <Component
      className={`font-display text-h4 font-semibold text-text-primary ${className}`}
      {...props}
    />
  );
}

export function CardDescription({ className = '', ...props }) {
  return <p className={`mt-1 text-body-sm text-text-secondary ${className}`} {...props} />;
}

export function CardContent({ className = '', ...props }) {
  return <div className={className} {...props} />;
}

export function CardFooter({ className = '', ...props }) {
  return <div className={`mt-5 flex flex-wrap items-center gap-3 ${className}`} {...props} />;
}

export function Panel({ className = '', ...props }) {
  return <Card variant="glass" className={className} {...props} />;
}

export default Card;
