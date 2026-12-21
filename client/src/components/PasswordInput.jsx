import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from './ui/Input';

const PasswordInput = forwardRef(function PasswordInput({ id, disabled, ...props }, ref) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="password-field">
      <Input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        className="password-field__input"
        disabled={disabled}
        {...props}
      />
      <button
        type="button"
        className="password-field__toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        aria-controls={id || undefined}
        disabled={disabled}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
});

export default PasswordInput;
