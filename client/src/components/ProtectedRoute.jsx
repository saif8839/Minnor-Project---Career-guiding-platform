import { useSelector, useDispatch } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';
import { restoreSession } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';

export default function ProtectedRoute({ children, requireRole }) {
  const dispatch = useDispatch();
  const location = useLocation();
  const { isAuthenticated, initialized, status, user, restoreFailed, error } = useSelector((s) => s.auth);

  // Never redirect while the stored session is still being verified.
  if (!initialized || status === 'restoring') {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card p-10 w-full max-w-md text-center">
          <div className="w-8 h-8 mx-auto mb-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Restoring your session...</p>
        </div>
      </div>
    );
  }

  // A temporary failure while verifying the session is not an invalid login.
  if (!isAuthenticated && restoreFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card p-8 text-center max-w-md">
          <div className="text-4xl mb-4">📡</div>
          <h2 className="text-white font-bold text-xl mb-2">Couldn't Verify Your Session</h2>
          <p className="text-slate-400 text-sm mb-6">
            {error || 'Check your connection and try again.'}
          </p>
          <button onClick={() => dispatch(restoreSession())} className="btn-cyan mx-auto">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireRole === 'expert' && !isApprovedExpert(user)) {
    const pending = isPendingExpert(user);
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card p-8 text-center max-w-md">
          <div className="text-4xl mb-4">{pending ? '⏳' : '🔒'}</div>
          <h2 className="text-white font-bold text-xl mb-2">
            {pending ? 'Verification Pending' : 'Approval Required'}
          </h2>
          <p className="text-slate-400 text-sm">
            {pending
              ? 'Your mentor request is awaiting review. You will be able to upload content once approved.'
              : 'Only approved mentors can upload content. You can request mentor verification from the Mentors page.'}
          </p>
        </div>
      </div>
    );
  }

  return children;
}
