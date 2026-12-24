import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowRight,
  Clock3,
  LogOut,
  Menu,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { logoutUser, restoreSession } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';
import Wordmark from './ui/Logo';
import Button from './ui/Button';
import { buttonClasses } from '../utils/buttonClasses';
import Badge from './ui/Badge';
import Skeleton from './ui/Skeleton';
import Tooltip from './ui/Tooltip';
import { ENABLE_MENTORSHIP } from '../utils/featureFlags';

const baseNavItems = [
  { to: '/', label: 'Home', end: true },
  { to: '/tree', label: 'Explore' },
  ...(ENABLE_MENTORSHIP ? [{ to: '/experts', label: 'Mentors' }] : []),
];

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-background';

export default function Navbar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { isAuthenticated, user, initialized, restoreFailed } = useSelector((s) => s.auth);
  const [menuOpen, setMenuOpen] = useState(false);

  const headerRef = useRef(null);
  const menuButtonRef = useRef(null);
  const mobilePanelRef = useRef(null);

  const approvedExpert = isApprovedExpert(user);
  const pendingExpert = isPendingExpert(user);

  const navItems = isAuthenticated
    ? [...baseNavItems, { to: '/summary', label: 'My Path' }]
    : baseNavItems;

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = () => {
    dispatch(logoutUser());
    navigate('/');
    setMenuOpen(false);
  };

  const handleRetrySession = () => {
    dispatch(restoreSession());
  };

  const initials =
    user?.name
      ?.split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  useEffect(() => {
    if (!menuOpen) return undefined;

    const firstInteractive = mobilePanelRef.current?.querySelector('a, button');
    firstInteractive?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    const handlePointerDown = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [menuOpen]);

  const desktopLinkClass = ({ isActive }) =>
    `group relative whitespace-nowrap rounded-sm px-2.5 py-2 text-body-sm font-medium transition-colors lg:px-3 ${focusRing} ${
      isActive ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `flex items-center justify-between rounded-md px-3 py-2.5 text-body-sm font-medium transition-colors ${focusRing} ${
      isActive
        ? 'bg-crimson/10 text-coral'
        : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
    }`;

  const statusBadges = (
    <>
      {approvedExpert && (
        <Badge variant="warning" size="sm" icon={ShieldCheck}>
          Expert
        </Badge>
      )}
      {pendingExpert && (
        <Badge variant="neutral" size="sm" icon={Clock3}>
          Pending
        </Badge>
      )}
    </>
  );

  return (
    <header
      ref={headerRef}
      className="fixed inset-x-0 top-0 z-50 border-b border-border/80 bg-background/80 backdrop-blur-xl"
    >
      <nav aria-label="Primary" className="@container mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-2 lg:gap-4">
          <Link
            to="/"
            onClick={closeMenu}
            aria-label="CareerPath home"
            className={`nav-brand rounded-md transition-opacity hover:opacity-90 ${focusRing}`}
          >
            <Wordmark />
          </Link>

          {/* Desktop navigation */}
          <div className="hidden items-center gap-0.5 @min-[45rem]:flex lg:gap-1">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={desktopLinkClass}>
                {({ isActive }) => (
                  <>
                    {item.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-3 -bottom-[3px] h-0.5 rounded-full transition-all duration-200 ${
                        isActive ? 'bg-coral opacity-100' : 'bg-border-strong opacity-0 group-hover:opacity-70'
                      }`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          {/* Desktop auth actions */}
          <div className="hidden items-center gap-1.5 @min-[45rem]:flex lg:gap-2">
            {!initialized ? (
              <Skeleton className="h-9 w-32" />
            ) : restoreFailed ? (
              <>
                <Button variant="ghost" size="sm" onClick={handleRetrySession}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry session
                </Button>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  Sign out
                </Button>
              </>
            ) : isAuthenticated ? (
              <>
                <Link
                  to="/account"
                  onClick={closeMenu}
                  aria-label="Account and data settings"
                  className={`flex items-center gap-2 rounded-full border border-border bg-surface/70 py-1 pl-1 pr-2 transition-colors hover:border-border-strong lg:pr-2.5 ${focusRing}`}
                >
                  <span
                    aria-hidden="true"
                    className="grid h-7 w-7 place-items-center rounded-full bg-[linear-gradient(140deg,#D43D40,#851919)] text-xs font-bold text-white"
                  >
                    {initials}
                  </span>
                  <span className="max-w-[4rem] truncate text-xs font-medium text-text-primary lg:max-w-[8rem]">
                    {user?.name || 'User'}
                  </span>
                  {statusBadges}
                </Link>
                <Tooltip label="Sign out">
                  <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Tooltip>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={buttonClasses({ variant: 'ghost', size: 'sm' })}
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className={buttonClasses({ variant: 'primary', size: 'sm' })}
                >
                  Get started
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            ref={menuButtonRef}
            type="button"
            className={`nav-menu-toggle inline-flex h-10 w-10 items-center justify-center rounded-md border border-border bg-surface/70 text-text-primary transition-colors hover:border-border-strong hover:bg-surface-hover @min-[45rem]:hidden ${focusRing}`}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile navigation */}
        {menuOpen && (
          <div
            id="mobile-navigation"
            ref={mobilePanelRef}
            className="animate-fade-in border-t border-border pb-5 pt-3 @min-[45rem]:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={closeMenu}
                  className={mobileLinkClass}
                >
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="h-1.5 w-1.5 rounded-full bg-coral" aria-hidden="true" />
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
              {!initialized ? (
                <Skeleton className="h-10 w-full" />
              ) : restoreFailed ? (
                <>
                  <Button variant="secondary" size="md" className="w-full" onClick={handleRetrySession}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Retry session
                  </Button>
                  <Button variant="ghost" size="md" className="w-full" onClick={handleLogout}>
                    Sign out
                  </Button>
                </>
              ) : isAuthenticated ? (
                <>
                  <Link
                    to="/account"
                    onClick={closeMenu}
                    aria-label="Account and data settings"
                    className={`flex items-center gap-3 rounded-lg border border-border bg-surface/70 px-3 py-2.5 transition-colors hover:border-border-strong ${focusRing}`}
                  >
                    <span
                      aria-hidden="true"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[linear-gradient(140deg,#D43D40,#851919)] text-xs font-bold text-white"
                    >
                      {initials}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">
                      {user?.name || 'User'}
                    </span>
                    {statusBadges}
                  </Link>
                  <Button variant="secondary" size="md" className="w-full" onClick={handleLogout}>
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign out
                  </Button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={closeMenu}
                    className={buttonClasses({ variant: 'secondary', size: 'md', className: 'w-full' })}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/signup"
                    onClick={closeMenu}
                    className={buttonClasses({ variant: 'primary', size: 'md', className: 'w-full' })}
                  >
                    Get started
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
