import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser, restoreSession } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';
import { useState } from 'react';

export default function Navbar() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user, initialized, restoreFailed } = useSelector((s) => s.auth);
  const [menuOpen, setMenuOpen] = useState(false);

  const approvedExpert = isApprovedExpert(user);
  const pendingExpert = isPendingExpert(user);

  const handleLogout = () => {
    dispatch(logoutUser());
    navigate('/');
    setMenuOpen(false);
  };

  const isActive = (path) => location.pathname === path;

  const statusBadge = (
    <>
      {approvedExpert && (
        <span className="chip chip-amber text-[10px] py-0.5 px-2">Expert</span>
      )}
      {pendingExpert && (
        <span className="chip text-[10px] py-0.5 px-2 bg-slate-800/60 text-slate-300 border border-slate-700">
          Pending review
        </span>
      )}
    </>
  );

  const navLink = (to, label) => (
    <Link
      to={to}
      onClick={() => setMenuOpen(false)}
      className={`text-sm font-medium transition-all duration-200 px-3 py-1.5 rounded-lg ${
        isActive(to)
          ? 'text-cyan-400 bg-cyan-400/10'
          : 'text-slate-400 hover:text-cyan-400 hover:bg-cyan-400/5'
      }`}
    >
      {label}
    </Link>
  );

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0A0E1A]/95 backdrop-blur-md border-b border-cyan-900/40 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 group" onClick={() => setMenuOpen(false)}>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-sm font-bold text-white shadow-lg shadow-cyan-500/20">
            P
          </div>
          <span className="font-mono font-bold text-white text-lg tracking-tight group-hover:text-cyan-400 transition-colors">
            Path<span className="text-cyan-400">Finder</span>
          </span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-6">
          {navLink('/', 'Home')}
          {navLink('/tree', 'Explore')}
          {navLink('/experts', 'Mentors')}
          {isAuthenticated && navLink('/summary', 'My Path')}
        </div>

        {/* Auth actions */}
        <div className="hidden md:flex items-center gap-3">
          {!initialized ? (
            <div className="skeleton h-8 w-28 rounded-lg" aria-label="Restoring session" />
          ) : restoreFailed ? (
            <>
              <button onClick={() => dispatch(restoreSession())} className="btn-outline text-sm py-1.5 px-4">
                Retry session
              </button>
              <button onClick={handleLogout} className="text-xs text-slate-400 hover:text-cyan-400 px-2">
                Sign out
              </button>
            </>
          ) : isAuthenticated ? (
            <>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-400/5 border border-cyan-900/50">
                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-xs font-bold text-white">
                  {user?.name?.[0]?.toUpperCase() || 'U'}
                </div>
                <span className="text-xs text-slate-300 font-medium">{user?.name || 'User'}</span>
                {statusBadge}
              </div>
              <button onClick={handleLogout} className="btn-outline text-sm py-1.5 px-4">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-outline text-sm py-1.5 px-4">Login</Link>
              <Link to="/signup" className="btn-cyan text-sm py-1.5 px-4">Sign Up</Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          className="md:hidden text-slate-400 hover:text-cyan-400 p-2"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
        >
          <div className={`w-5 h-0.5 bg-current mb-1 transition-all ${menuOpen ? 'rotate-45 translate-y-1.5' : ''}`} />
          <div className={`w-5 h-0.5 bg-current mb-1 transition-all ${menuOpen ? 'opacity-0' : ''}`} />
          <div className={`w-5 h-0.5 bg-current transition-all ${menuOpen ? '-rotate-45 -translate-y-1.5' : ''}`} />
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden bg-[#0A0E1A]/95 backdrop-blur-md border-t border-cyan-900/40 px-4 py-4 flex flex-col gap-2">
          {navLink('/', 'Home')}
          {navLink('/tree', 'Explore')}
          {navLink('/experts', 'Mentors')}
          {isAuthenticated && navLink('/summary', 'My Path')}
          <div className="border-t border-cyan-900/40 pt-3 mt-2 flex flex-col gap-2">
            {!initialized ? (
              <div className="skeleton h-9 w-full rounded-lg" aria-label="Restoring session" />
            ) : restoreFailed ? (
              <>
                <button onClick={() => { setMenuOpen(false); dispatch(restoreSession()); }} className="btn-outline text-sm py-2 w-full text-center">
                  Retry session
                </button>
                <button onClick={handleLogout} className="text-xs text-slate-400 hover:text-cyan-400 py-1">
                  Sign out
                </button>
              </>
            ) : isAuthenticated ? (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-cyan-400/5 border border-cyan-900/50">
                  <span className="text-xs text-slate-300 font-medium">{user?.name || 'User'}</span>
                  {statusBadge}
                </div>
                <button onClick={handleLogout} className="btn-outline text-sm py-2 w-full text-center">Logout</button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-outline text-sm py-2 text-center" onClick={() => setMenuOpen(false)}>Login</Link>
                <Link to="/signup" className="btn-cyan text-sm py-2 text-center justify-center" onClick={() => setMenuOpen(false)}>Sign Up</Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
