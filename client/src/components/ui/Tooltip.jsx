import { cloneElement, useEffect, useId, useRef, useState } from 'react';

const positions = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

export default function Tooltip({ label, children, side = 'bottom', className = '' }) {
  const [open, setOpen] = useState(false);
  const timerRef = useRef(null);
  const id = useId();

  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (!label) return children;

  const show = (immediate = false) => {
    clearTimeout(timerRef.current);
    if (immediate) {
      setOpen(true);
    } else {
      timerRef.current = setTimeout(() => setOpen(true), 350);
    }
  };

  const hide = () => {
    clearTimeout(timerRef.current);
    setOpen(false);
  };

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => show()}
      onMouseLeave={hide}
      onFocusCapture={() => show(true)}
      onBlurCapture={hide}
      onKeyDown={(event) => {
        if (event.key === 'Escape') hide();
      }}
    >
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`animate-fade-in pointer-events-none absolute z-50 whitespace-nowrap rounded-sm border border-border-strong bg-surface-hover px-2 py-1 text-[11px] font-medium text-text-primary shadow-raised ${
            positions[side] ?? positions.bottom
          }`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
