import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ArrowLeft, Lock, ShieldCheck, Trash2, TriangleAlert, UserRound,
} from 'lucide-react';
import { clearDeleteError, deleteAccount } from '../store/slices/authSlice';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { buttonClasses } from '../utils/buttonClasses';
import { ENABLE_MENTORSHIP } from '../utils/featureFlags';

export default function Account() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, initialized, isAuthenticated, deleting, deleteError } = useSelector((s) => s.auth);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState(null);

  useEffect(() => () => dispatch(clearDeleteError()), [dispatch]);

  function clearErrors() {
    if (formError) setFormError(null);
    if (deleteError) dispatch(clearDeleteError());
  }

  async function handleDelete(event) {
    event.preventDefault();
    if (deleting) return;
    if (!password) {
      setFormError('Enter your current password to delete your account.');
      return;
    }
    if (confirm !== 'DELETE') {
      setFormError('Type DELETE exactly to confirm account deletion.');
      return;
    }
    setFormError(null);
    const result = await dispatch(deleteAccount({ password, confirm }));
    if (deleteAccount.fulfilled.match(result)) {
      navigate('/', { replace: true });
    }
  }

  if (!initialized) {
    return (
      <div className="career-workspace">
        <div className="workspace-shell">
          <div className="mx-auto max-w-3xl">
            <Card className="p-8" role="status">
              <p className="text-body-sm text-text-secondary">Restoring your session...</p>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="career-workspace">
        <div className="workspace-shell">
          <Link className="workspace-back" to="/">
            <ArrowLeft size={15} aria-hidden="true" /> Back to home
          </Link>
          <header className="workspace-header">
            <p className="workspace-kicker"><ShieldCheck size={16} aria-hidden="true" /> Account and data</p>
            <h1>Account &amp; data</h1>
            <p>Sign in to review your account, delete reports or delete your account.</p>
          </header>
          <div className="mx-auto max-w-3xl">
            <Card className="p-8 text-center">
              <p className="text-body-sm text-text-secondary">
                Account deletion requires a signed-in session so we can confirm your password.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link to="/login" className={buttonClasses({ variant: 'primary', size: 'md' })}>Sign in</Link>
                <Link to="/privacy" className={buttonClasses({ variant: 'secondary', size: 'md' })}>Privacy notice</Link>
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="career-workspace">
      <div className="workspace-shell">
        <Link className="workspace-back" to="/">
          <ArrowLeft size={15} aria-hidden="true" /> Back to home
        </Link>

        <header className="workspace-header">
          <p className="workspace-kicker"><ShieldCheck size={16} aria-hidden="true" /> Account and data</p>
          <h1>Account &amp; data</h1>
          <p>Review what is linked to your account and permanently delete your data.</p>
        </header>

        <div className="mx-auto max-w-3xl">

        <Card className="mb-6 p-6 sm:p-8" aria-labelledby="account-profile-title">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="workspace-kicker"><UserRound size={15} aria-hidden="true" /> Signed in</p>
              <h2 id="account-profile-title" className="mt-2 font-display text-h3 font-semibold text-text-primary">
                {user?.name || 'Account'}
              </h2>
              <p className="mt-1 break-all text-body-sm text-text-secondary">{user?.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant="neutral">Role: {user?.role || 'student'}</Badge>
                {ENABLE_MENTORSHIP && user?.expertStatus && user.expertStatus !== 'none' && (
                  <Badge variant={user.expertStatus === 'approved' ? 'warning' : 'neutral'}>
                    Mentor status: {user.expertStatus}
                  </Badge>
                )}
              </div>
            </div>
            <Link to="/privacy" className={buttonClasses({ variant: 'secondary', size: 'sm' })}>
              Privacy notice
            </Link>
          </div>
          <p className="mt-5 text-body-sm text-text-secondary">
            Delete individual reports from their report page. Reports and translations linked to your
            account are also removed when you delete the account.
          </p>
        </Card>

        <Card variant="danger" className="p-6 sm:p-8" aria-labelledby="delete-account-title">
          <p className="workspace-kicker"><TriangleAlert size={15} aria-hidden="true" /> Danger zone</p>
          <h2 id="delete-account-title" className="mt-2 font-display text-h3 font-semibold text-text-primary">
            Delete account permanently
          </h2>
          <p className="mt-2 text-body-sm text-text-secondary">
            This cannot be undone. Deleting your account will:
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-body-sm text-text-secondary marker:text-danger">
            <li>Sign you out of every session and device.</li>
            <li>Remove your account, saved reports and their Hindi translations.</li>
            {ENABLE_MENTORSHIP && <li>Remove your linked mentor profile and short-lived AI usage counters.</li>}
            {!ENABLE_MENTORSHIP && <li>Remove short-lived AI usage counters linked to your account.</li>}
            <li>Keep shared career-map nodes and legacy public mentor profiles that are not linked to your account.</li>
          </ul>

          <form className="mt-6 space-y-4" onSubmit={handleDelete} noValidate>
            <Field label="Current password" htmlFor="account-password" required>
              <Input
                id="account-password"
                name="password"
                type="password"
                value={password}
                onChange={(event) => { setPassword(event.target.value); clearErrors(); }}
                leadingIcon={Lock}
                autoComplete="current-password"
                placeholder="Enter your current password"
                disabled={deleting}
                required
              />
            </Field>

            <Field
              label="Confirmation"
              htmlFor="account-confirm"
              required
              hint="Type DELETE in capital letters to confirm."
            >
              <Input
                id="account-confirm"
                name="confirm"
                type="text"
                value={confirm}
                onChange={(event) => { setConfirm(event.target.value); clearErrors(); }}
                autoComplete="off"
                placeholder="DELETE"
                disabled={deleting}
                required
              />
            </Field>

            {(formError || deleteError) && (
              <Alert variant="danger" title="Account not deleted">
                {formError || deleteError}
              </Alert>
            )}

            <Button
              type="submit"
              variant="danger"
              size="md"
              loading={deleting}
              id="delete-account-btn"
            >
              {!deleting && <Trash2 size={16} aria-hidden="true" />}
              {deleting ? 'Deleting account...' : 'Delete account permanently'}
            </Button>
          </form>
        </Card>
        </div>
      </div>
    </div>
  );
}
