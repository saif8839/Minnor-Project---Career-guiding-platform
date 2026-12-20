import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { buttonClasses } from '../../utils/buttonClasses';

const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    className = '',
    loading = false,
    disabled,
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses({ variant, size, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});

export default Button;
