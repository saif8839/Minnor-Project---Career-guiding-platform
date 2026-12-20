import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { loginUser, clearError } from '../store/slices/authSlice';
import Alert from '../components/ui/Alert';
import AmbientGradient from '../components/ui/AmbientGradient';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Field, Input } from '../components/ui/Input';
import { LogoMark } from '../components/ui/Logo';

export default function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [form, setForm] = useState({ email: '', password: '' });

  useEffect(() => {
    if (isAuthenticated) navigate('/');
    return () => dispatch(clearError());
  }, [isAuthenticated, navigate, dispatch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    dispatch(loginUser(form));
  };

  return (
    <div className="grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-24">
      <AmbientGradient
        variant="burgundy"
        className="left-1/2 top-1/2 h-[32rem] w-[32rem] -translate-x-1/2 -translate-y-1/2"
      />
      <AmbientGradient variant="coral" className="-right-24 top-16 h-72 w-72" />

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <LogoMark size="lg" />
          </div>
          <h1 className="font-display text-h2 font-bold text-text-primary">Welcome Back</h1>
          <p className="mt-1 text-body-sm text-text-secondary">
            Sign in to continue your career journey
          </p>
        </div>

        {/* Card */}
        <Card variant="glass" className="p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <Field label="Email Address" htmlFor="login-email" required>
              <Input
                id="login-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="student@example.com"
                leadingIcon={Mail}
                autoComplete="email"
                required
              />
            </Field>

            <Field label="Password" htmlFor="login-password" required>
              <Input
                id="login-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                leadingIcon={Lock}
                autoComplete="current-password"
                required
              />
            </Field>

            {error && <Alert variant="danger">{error}</Alert>}

            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full"
              id="login-submit-btn"
            >
              {loading ? (
                'Signing in...'
              ) : (
                <>
                  Sign In
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-6 text-center">
            <p className="text-body-sm text-text-secondary">
              Don&apos;t have an account?{' '}
              <Link
                to="/signup"
                className="rounded-sm font-semibold text-coral transition-colors hover:text-coral/80"
              >
                Sign up free
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
