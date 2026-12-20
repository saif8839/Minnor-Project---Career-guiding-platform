import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Backpack, GraduationCap, Lock, Mail, UserRound } from 'lucide-react';
import { registerUser, clearError } from '../store/slices/authSlice';
import Alert from '../components/ui/Alert';
import AmbientGradient from '../components/ui/AmbientGradient';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { LogoMark } from '../components/ui/Logo';

const roles = [
  { value: false, label: 'Student', icon: Backpack },
  { value: true, label: 'Mentor', icon: GraduationCap },
];

export default function Signup() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [requestExpert, setRequestExpert] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate('/');
    return () => dispatch(clearError());
  }, [isAuthenticated, navigate, dispatch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    dispatch(registerUser({ ...form, requestExpert }));
  };

  return (
    <div className="grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-24">
      <AmbientGradient
        variant="burgundy"
        className="left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2"
      />
      <AmbientGradient variant="coral" className="-left-24 top-16 h-72 w-72" />

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <LogoMark size="lg" />
          </div>
          <h1 className="font-display text-h2 font-bold text-text-primary">Create Account</h1>
          <p className="mt-1 text-body-sm text-text-secondary">
            Join PathFinder and start exploring
          </p>
        </div>

        {/* Card */}
        <Card variant="glass" className="p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <Field label="Full Name" htmlFor="signup-name" required>
              <Input
                id="signup-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Arjun Sharma"
                leadingIcon={UserRound}
                autoComplete="name"
                required
              />
            </Field>

            <Field label="Email Address" htmlFor="signup-email" required>
              <Input
                id="signup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="arjun@example.com"
                leadingIcon={Mail}
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Password" htmlFor="signup-password" required>
              <Input
                id="signup-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Min 8 chars, letters & numbers"
                leadingIcon={Lock}
                autoComplete="new-password"
                required
                minLength={6}
              />
            </Field>

            {/* Role selector */}
            <div>
              <p className="mb-2 text-eyebrow font-semibold uppercase text-text-secondary">
                I am a...
              </p>
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="Account type">
                {roles.map(({ value, label, icon: Icon }) => {
                  const selected = requestExpert === value;
                  return (
                    <Button
                      key={label}
                      type="button"
                      variant={
                        selected ? (value ? 'accent' : 'primary') : 'secondary'
                      }
                      onClick={() => setRequestExpert(value)}
                      aria-pressed={selected}
                      className="w-full"
                      id={value ? 'role-expert' : 'role-student'}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </Button>
                  );
                })}
              </div>
              {requestExpert && (
                <p className="mt-2 text-xs text-text-muted">
                  Mentor accounts require approval before uploading videos.
                </p>
              )}
            </div>

            {error && <Alert variant="danger">{error}</Alert>}

            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full"
              id="signup-submit-btn"
            >
              {loading ? (
                'Creating account...'
              ) : (
                <>
                  Create Account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-6 text-center">
            <p className="text-body-sm text-text-secondary">
              Already have an account?{' '}
              <Link
                to="/login"
                className="rounded-sm font-semibold text-coral transition-colors hover:text-coral/80"
              >
                Sign in
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
