import { forwardRef } from 'react';

const baseControl =
  'w-full rounded-md border border-border bg-background/60 px-3.5 text-sm text-text-primary transition-colors duration-200 placeholder:text-text-muted hover:border-border-strong focus:border-crimson/70 focus:outline-none focus:ring-2 focus:ring-crimson/25 disabled:cursor-not-allowed disabled:opacity-55';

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
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
      )}
      <input
        ref={ref}
        id={id}
        className={`${baseControl} h-11 ${LeadingIcon ? 'pl-10' : ''} ${className}`}
        {...props}
      />
    </div>
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', ...props }, ref) {
  return <textarea ref={ref} className={`${baseControl} min-h-24 py-3 ${className}`} {...props} />;
});
