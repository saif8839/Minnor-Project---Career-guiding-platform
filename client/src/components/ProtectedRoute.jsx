import { useSelector } from 'react-redux';
import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children, requireRole }) {
  const { isAuthenticated, role } = useSelector((s) => s.auth);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requireRole && role !== requireRole) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card p-8 text-center max-w-md">
          <div className="text-4xl mb-4">🔒</div>
          <h2 className="text-white font-bold text-xl mb-2">Access Restricted</h2>
          <p className="text-slate-400 text-sm">
            This section is only available to <span className="text-amber-400 font-semibold">{requireRole}s</span>.
          </p>
        </div>
      </div>
    );
  }

  return children;
}
