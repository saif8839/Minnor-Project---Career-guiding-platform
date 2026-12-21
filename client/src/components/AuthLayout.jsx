import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Sparkles } from 'lucide-react';
import Card from './ui/Card';
import '../pages/auth.css';

const visualCopy = {
  login: {
    label: 'A luminous path crossing layered hills toward a glowing eclipse',
    eyebrow: 'Keep going',
    quote: 'Every detour is part of the route.',
    note: 'Follow a thread of curiosity and keep moving toward work that fits.',
  },
  signup: {
    label: 'A sunlit path rises through layered hills beneath a field of stars',
    eyebrow: 'Your next chapter',
    quote: 'Curiosity is a starting point. Growth is the journey.',
    note: 'Explore what fits and learn from people who have walked the path.',
  },
};

function AuthVisual({ variant }) {
  const copy = visualCopy[variant] ?? visualCopy.login;

  return (
    <aside className="auth-visual" aria-label={copy.label}>
      <div className="auth-visual__wash" aria-hidden="true" />
      <div className="auth-visual__beams" aria-hidden="true" />
      <svg
        className="auth-visual__art"
        viewBox="0 0 640 780"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id="auth-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff5f5" stopOpacity="0.95" />
            <stop offset="28%" stopColor="#ffc4c4" stopOpacity="0.72" />
            <stop offset="56%" stopColor="#ff7777" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#851919" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="auth-orb" cx="42%" cy="36%" r="68%">
            <stop offset="0%" stopColor="#3d1b20" />
            <stop offset="58%" stopColor="#1d1013" />
            <stop offset="100%" stopColor="#0d0809" />
          </radialGradient>
          <linearGradient id="auth-rim" x1="16%" y1="4%" x2="86%" y2="96%">
            <stop offset="0%" stopColor="#fff7f5" />
            <stop offset="32%" stopColor="#ffc4c4" />
            <stop offset="64%" stopColor="#ff7777" />
            <stop offset="100%" stopColor="#851919" />
          </linearGradient>
          <linearGradient id="auth-ridge-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5c1c24" />
            <stop offset="100%" stopColor="#1a1012" />
          </linearGradient>
          <linearGradient id="auth-ridge-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2f1217" />
            <stop offset="100%" stopColor="#150c0e" />
          </linearGradient>
          <linearGradient id="auth-path" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff7777" stopOpacity="0" />
            <stop offset="20%" stopColor="#ff8f8a" stopOpacity="0.55" />
            <stop offset="56%" stopColor="#ffc4c4" />
            <stop offset="100%" stopColor="#fff5f5" />
          </linearGradient>
          <filter id="auth-blur-xl" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="26" />
          </filter>
          <filter id="auth-blur-md" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="auth-blur-sm" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        {/* Rising constellation: small points tracing an upward arc */}
        <g fill="none" stroke="#ffc4c4" strokeOpacity="0.24" strokeWidth="1">
          <path d="M96 128 L152 96 L206 118 L262 78 L318 100 L366 60" />
          <path d="M152 96 L176 60 M262 78 L244 42" />
        </g>
        <g fill="#ffd7d2">
          <circle cx="96" cy="128" r="2.4" opacity="0.75" />
          <circle cx="152" cy="96" r="3.2" opacity="0.85" />
          <circle cx="206" cy="118" r="2" opacity="0.6" />
          <circle cx="262" cy="78" r="3" opacity="0.85" />
          <circle cx="318" cy="100" r="2.2" opacity="0.65" />
          <circle cx="366" cy="60" r="3.4" opacity="0.9" />
          <circle cx="176" cy="60" r="1.5" opacity="0.5" />
          <circle cx="244" cy="42" r="1.6" opacity="0.5" />
        </g>
        <g fill="#fff5f5">
          <circle cx="58" cy="236" r="1.4" opacity="0.4" />
          <circle cx="128" cy="308" r="1.6" opacity="0.34" />
          <circle cx="204" cy="196" r="1.3" opacity="0.4" />
          <circle cx="306" cy="168" r="1.5" opacity="0.36" />
          <circle cx="44" cy="350" r="1.2" opacity="0.32" />
          <circle cx="380" cy="140" r="1.6" opacity="0.42" />
          <circle cx="238" cy="286" r="1.2" opacity="0.3" />
          <circle cx="596" cy="408" r="1.5" opacity="0.34" />
          <circle cx="70" cy="456" r="1.3" opacity="0.28" />
        </g>

        {/* Eclipse / horizon sun */}
        <circle cx="452" cy="224" r="228" fill="url(#auth-sun-glow)" />
        <circle
          cx="452"
          cy="224"
          r="128"
          fill="none"
          stroke="url(#auth-rim)"
          strokeWidth="18"
          opacity="0.4"
          filter="url(#auth-blur-md)"
        />
        <circle cx="452" cy="224" r="152" fill="none" stroke="url(#auth-rim)" strokeWidth="1" opacity="0.26" />
        <circle cx="452" cy="224" r="128" fill="url(#auth-orb)" />
        <circle cx="452" cy="224" r="128" fill="none" stroke="url(#auth-rim)" strokeWidth="3.2" />
        <path
          d="M348 286 A128 128 0 0 1 452 96"
          fill="none"
          stroke="#fff7f5"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.75"
          filter="url(#auth-blur-sm)"
        />

        {/* Layered hills */}
        <path
          d="M0 492 C 96 450 182 462 272 430 C 370 394 468 416 640 348 L640 780 L0 780 Z"
          fill="url(#auth-ridge-back)"
          opacity="0.92"
        />
        <path
          d="M0 560 C 126 522 224 534 328 500 C 432 466 524 492 640 448 L640 780 L0 780 Z"
          fill="url(#auth-ridge-mid)"
        />
        <g fill="none" stroke="#ffc4c4" strokeOpacity="0.09" strokeWidth="1">
          <path d="M34 536 C 138 506 228 516 324 486 C 420 456 510 472 612 436" />
          <path d="M-10 604 C 120 570 232 582 346 548 C 458 516 546 530 654 494" />
        </g>
        <path
          d="M0 654 C 124 618 232 634 344 600 C 462 564 548 584 640 550 L640 780 L0 780 Z"
          fill="#120b0d"
        />

        {/* Alternate routes branching from the main path */}
        <g fill="none" strokeLinecap="round">
          <path
            d="M292 634 C 372 662 452 652 540 604"
            stroke="#ffc4c4"
            strokeOpacity="0.3"
            strokeWidth="1.6"
            strokeDasharray="2 8"
          />
          <path
            d="M364 476 C 420 486 478 512 566 508"
            stroke="#ff7777"
            strokeOpacity="0.28"
            strokeWidth="1.5"
            strokeDasharray="2 8"
          />
          <path
            d="M292 634 C 240 610 216 564 208 512"
            stroke="#ff7777"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            strokeDasharray="2 8"
          />
        </g>

        {/* The main luminous path */}
        <path
          d="M58 742 C 150 704 236 692 292 634 C 348 576 304 522 364 476 C 424 430 508 434 536 360 C 542 342 542 326 542 314"
          fill="none"
          stroke="url(#auth-path)"
          strokeWidth="20"
          strokeLinecap="round"
          opacity="0.55"
          filter="url(#auth-blur-md)"
        />
        <path
          d="M58 742 C 150 704 236 692 292 634 C 348 576 304 522 364 476 C 424 430 508 434 536 360 C 542 342 542 326 542 314"
          fill="none"
          stroke="url(#auth-path)"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M58 742 C 150 704 236 692 292 634 C 348 576 304 522 364 476 C 424 430 508 434 536 360 C 542 342 542 326 542 314"
          fill="none"
          stroke="#fff5f5"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.7"
        />

        {/* Waypoints along the path */}
        {[
          [150, 705],
          [272, 652],
          [318, 588],
          [344, 512],
          [424, 448],
          [520, 382],
          [542, 314],
        ].map(([cx, cy], index) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="15" fill="#ffc4c4" opacity="0.2" filter="url(#auth-blur-sm)" />
            <circle cx={cx} cy={cy} r="6.8" fill="#190e11" stroke="url(#auth-rim)" strokeWidth="1.5" />
            <circle cx={cx} cy={cy} r="2.4" fill="#fff5f5" opacity={index === 6 ? 1 : 0.85} />
          </g>
        ))}
      </svg>

      <div className="auth-visual__copy">
        <p className="auth-visual__eyebrow">
          <Sparkles size={13} aria-hidden="true" />
          {copy.eyebrow}
        </p>
        <p className="auth-visual__quote">{copy.quote}</p>
        <p className="auth-visual__note">{copy.note}</p>
      </div>
    </aside>
  );
}

export default function AuthLayout({ variant = 'login', kicker, title, lede, footer, children }) {
  return (
    <div className={`auth-page auth-page--${variant}`}>
      <div className="auth-atmosphere" aria-hidden="true">
        <span className="auth-atmosphere__glow auth-atmosphere__glow--one" />
        <span className="auth-atmosphere__glow auth-atmosphere__glow--two" />
        <span className="auth-atmosphere__grid" />
      </div>

      <div className="auth-shell">
        <div className="auth-column">
          <Link to="/" className="auth-back">
            <ArrowLeft size={15} aria-hidden="true" />
            Back to home
          </Link>

          <header className="auth-heading">
            <p className="auth-kicker">
              <Compass size={14} aria-hidden="true" />
              {kicker}
            </p>
            <h1 id="auth-title">{title}</h1>
            <p className="auth-lede">{lede}</p>
          </header>

          <Card className="auth-card">{children}</Card>

          {footer && <div className="auth-switch">{footer}</div>}
        </div>

        <AuthVisual variant={variant} />
      </div>
    </div>
  );
}
