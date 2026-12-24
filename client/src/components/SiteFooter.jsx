import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';

export default function SiteFooter() {
  const location = useLocation();
  const isAuthenticated = useSelector((s) => s.auth.isAuthenticated);

  // The landing page has its own styled footer with a privacy link.
  if (location.pathname === '/') return null;

  const linkClass =
    'rounded-sm text-body-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-background';

  return (
    <footer className="border-t border-border/70 px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 text-body-sm text-text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>No ads or third-party tracking. AI suggestions are unverified exploration aids.</p>
        <nav aria-label="Privacy and account" className="flex flex-wrap items-center gap-4">
          <Link to="/privacy" className={linkClass}>Privacy notice</Link>
          {isAuthenticated && <Link to="/account" className={linkClass}>Account &amp; data</Link>}
        </nav>
      </div>
    </footer>
  );
}
