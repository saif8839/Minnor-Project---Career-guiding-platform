import { forwardRef } from 'react';

const baseControl =
  'w-full rounded-md border border-border bg-background/60 px-[min(0.875rem,4.5vw)] text-base text-text-primary transition-colors duration-200 placeholder:text-text-muted hover:border-border-strong focus:border-crimson/70 focus:outline-none focus:ring-2 focus:ring-crimson/25 disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm';

export function Field({ label, htmlFor, hint, error, required, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="mb-2 block text-eyebrow font-semibold uppercase text-text-secondary"
        >
          {label}{' '}
          {required && (
            <span className="text-coral" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          className="mt-2 text-xs text-danger"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={htmlFor ? `${htmlFor}-hint` : undefined} className="mt-2 text-xs text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input(
  { className = '', leadingIcon: LeadingIcon, id, ...props },
  ref,
) {
  return (
    <div className="relative">
      {LeadingIcon && (
        <LeadingIcon
          className="pointer-events-none absolute left-[min(0.875rem,4.5vw)] top-1/2 h-[min(1rem,5vw)] w-[min(1rem,5vw)] -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        id={id}
        className={`${baseControl} h-11 ${LeadingIcon ? 'pl-[min(2.5rem,17vw)]' : ''} ${className}`}
        {...props}
      />
    </div>
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', ...props }, ref) {
  return <textarea ref={ref} className={`${baseControl} min-h-24 py-3 ${className}`} {...props} />;
});
