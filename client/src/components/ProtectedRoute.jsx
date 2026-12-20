import { useSelector, useDispatch } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';
import { Clock3, Loader2, LockKeyhole, RotateCcw, WifiOff } from 'lucide-react';
import { restoreSession } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert } from '../utils/expertAccess';
import Button from './ui/Button';
import Card from './ui/Card';

export default function ProtectedRoute({ children, requireRole }) {
  const dispatch = useDispatch();
  const location = useLocation();
  const { isAuthenticated, initialized, status, user, restoreFailed, error } =
    useSelector((s) => s.auth);

  // Never redirect while the stored session is still being verified.
  if (!initialized || status === 'restoring') {
    return (
      <div className="grid-bg flex min-h-screen items-center justify-center px-4">
        <Card
          variant="glass"
          className="w-full max-w-md p-10 text-center"
          role="status"
          aria-label="Restoring your session"
        >
          <Loader2 className="mx-auto mb-4 h-7 w-7 animate-spin text-coral" aria-hidden="true" />
          <p className="text-body-sm text-text-secondary">Restoring your session...</p>
        </Card>
      </div>
    );
  }

  // A temporary failure while verifying the session is not an invalid login.
  if (!isAuthenticated && restoreFailed) {
    return (
      <div className="grid-bg flex min-h-screen items-center justify-center px-4">
        <Card className="max-w-md p-8 text-center" role="alert">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-danger/25 bg-danger/10 text-danger">
            <WifiOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-h3 font-bold text-text-primary">
            Couldn&apos;t Verify Your Session
          </h2>
          <p className="mt-2 text-body-sm text-text-secondary">
            {error || 'Check your connection and try again.'}
          </p>
          <Button onClick={() => dispatch(restoreSession())} className="mx-auto mt-6">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireRole === 'expert' && !isApprovedExpert(user)) {
    const pending = isPendingExpert(user);
    const StatusIcon = pending ? Clock3 : LockKeyhole;
    return (
      <div className="grid-bg flex min-h-screen items-center justify-center px-4">
        <Card className="max-w-md p-8 text-center" role="status">
          <div
            className={`mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border ${
              pending
                ? 'border-warning/25 bg-warning/10 text-warning'
                : 'border-crimson/30 bg-crimson/10 text-coral'
            }`}
          >
            <StatusIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-h3 font-bold text-text-primary">
            {pending ? 'Verification Pending' : 'Approval Required'}
          </h2>
          <p className="mt-2 text-body-sm text-text-secondary">
            {pending
              ? 'Your mentor request is awaiting review. You will be able to upload content once approved.'
              : 'Only approved mentors can upload content. You can request mentor verification from the Mentors page.'}
          </p>
        </Card>
      </div>
    );
  }

  return children;
}
