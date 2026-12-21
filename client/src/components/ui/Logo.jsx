import { Link } from 'react-router-dom';

const markSizes = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
};

const glyphSizes = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
};

export function LogoMark({ className = '', size = 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={`pf-logo-mark relative inline-grid shrink-0 place-items-center border border-white/10 bg-[linear-gradient(140deg,#D43D40_0%,#851919_100%)] text-white shadow-crimson ${
        markSizes[size] ?? markSizes.md
      } ${className}`}
    >
      <svg
        className={glyphSizes[size] ?? glyphSizes.md}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M5.5 17.5c0-4.2 2.9-5.2 6.5-5.2s6.5-1 6.5-5.3"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="1.5 3"
        />
        <circle cx="5.5" cy="17.5" r="2.3" fill="currentColor" />
        <circle cx="18.5" cy="7" r="2.3" fill="currentColor" />
      </svg>
    </span>
  );
}

export default function Wordmark({ className = '', size = 'md', asLink = false }) {
  const textSize = size === 'lg' ? 'text-2xl' : 'text-lg';
  const content = (
    <>
      <LogoMark size={size} />
      <span
        className={`pf-logo-text font-display ${textSize} font-bold tracking-[-0.03em] text-text-primary`}
      >
        Path<span className="text-coral">Finder</span>
      </span>
    </>
  );

  if (asLink) {
    return (
      <Link to="/" className={`inline-flex items-center gap-2.5 ${className}`}>
        {content}
      </Link>
    );
  }

  return <span className={`inline-flex items-center gap-2.5 ${className}`}>{content}</span>;
}
