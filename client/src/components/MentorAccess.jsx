import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock3,
  GraduationCap,
  LockKeyhole,
  RotateCcw,
  Send,
  ShieldCheck,
  ShieldX,
  Upload,
  X,
} from 'lucide-react';
import { requestExpert, clearError } from '../store/slices/authSlice';
import { isApprovedExpert, isPendingExpert, isRejectedExpert } from '../utils/expertAccess';
import Alert from './ui/Alert';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Card from './ui/Card';
import Skeleton from './ui/Skeleton';
import { buttonClasses } from '../utils/buttonClasses';

export default function MentorAccess({ showUpload, onToggleUpload }) {
  const dispatch = useDispatch();
  const { isAuthenticated, user, loading, error, initialized } = useSelector((s) => s.auth);
  const approved = isApprovedExpert(user);
  const pending = isPendingExpert(user);
  const rejected = isRejectedExpert(user);

  // A failed request error belongs to this page, not to the next screen visited.
  useEffect(() => () => dispatch(clearError()), [dispatch]);

  // Wait for the stored session check so the panel never flashes the wrong state.
  if (!initialized) {
    return (
      <Card className="access-card" role="status" aria-label="Checking mentor access">
        <div className="space-y-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-8 w-36 rounded-md" />
        </div>
      </Card>
    );
  }

  if (!isAuthenticated) {
    return (
      <Card className="access-card access-card--guest">
        <div className="access-card__head">
          <span className="access-icon">
            <GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <p className="mentors-kicker">For mentors</p>
        </div>
        <h2>Share the path you have walked.</h2>
        <p>
          Sign in to request mentor access. Approved mentors can share YouTube video guidance with
          students exploring career paths.
        </p>
        <div className="access-actions">
          <Link to="/login" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
            Sign in
          </Link>
          <Link to="/signup" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
            Create account
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </Card>
    );
  }

  if (approved) {
    return (
      <Card className="access-card access-card--approved">
        <div className="access-card__head">
          <span className="access-icon access-icon--success">
            <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <Badge variant="success" size="sm" icon={ShieldCheck}>
            Approved mentor
          </Badge>
        </div>
        <h2>Mentor tools are open.</h2>
        <p>
          Your mentor access is approved. Share a YouTube video to guide students exploring career
          paths.
        </p>
        <div className="access-actions">
          <Button
            id="upload-expert-btn"
            variant={showUpload ? 'secondary' : 'primary'}
            size="sm"
            onClick={onToggleUpload}
            aria-expanded={showUpload}
            aria-controls="mentor-upload-panel"
          >
            {showUpload ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {showUpload ? 'Close upload form' : 'Upload mentor video'}
          </Button>
        </div>
      </Card>
    );
  }

  if (pending) {
    return (
      <Card className="access-card access-card--pending">
        <div className="access-card__head">
          <span className="access-icon access-icon--warning">
            <Clock3 className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <Badge variant="warning" size="sm" icon={Clock3}>
            Pending review
          </Badge>
        </div>
        <h2>Your request is awaiting review.</h2>
        <p>
          Mentor requests are approved manually. Student access stays active while you wait, and
          video uploads unlock once your account is approved.
        </p>
        <ol className="access-steps" aria-label="Mentor access progress">
          <li className="is-done">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Request received
          </li>
          <li className="is-current" aria-current="step">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            Awaiting approval
          </li>
          <li>
            <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
            Upload access
          </li>
        </ol>
      </Card>
    );
  }

  return (
    <Card className={`access-card${rejected ? ' access-card--rejected' : ''}`}>
      <div className="access-card__head">
        <span className={`access-icon${rejected ? ' access-icon--danger' : ''}`}>
          {rejected ? (
            <ShieldX className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </span>
        {rejected ? (
          <Badge variant="danger" size="sm" icon={ShieldX}>
            Not approved
          </Badge>
        ) : (
          <p className="mentors-kicker">Mentor access</p>
        )}
      </div>
      <h2>{rejected ? 'Your last request was not approved.' : 'Want to mentor students?'}</h2>
      <p>
        {rejected
          ? 'Your student account still has full access to explore paths and watch mentor videos. If your situation has changed, you can ask for your request to be reviewed again.'
          : 'Mentor access is reviewed before uploads are enabled. Send a request and your account will be marked pending while it is reviewed.'}
      </p>
      {error && (
        <Alert variant="danger" className="mt-4">
          {error}
        </Alert>
      )}
      <div className="access-actions">
        <Button
          id="request-expert-btn"
          variant={rejected ? 'secondary' : 'primary'}
          size="sm"
          loading={loading}
          onClick={() => dispatch(requestExpert())}
        >
          {!loading &&
            (rejected ? (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            ))}
          {loading ? 'Submitting request...' : rejected ? 'Request review again' : 'Request mentor access'}
        </Button>
      </div>
    </Card>
  );
}
