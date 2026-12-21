import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { loginUser, clearError } from '../store/slices/authSlice';
import { validateLogin } from '../utils/authValidation';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { Field, Input } from '../components/ui/Input';

export default function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  // Do not show an error left over from another auth action (e.g. a mentor request).
  useEffect(() => {
    dispatch(clearError());
    return () => dispatch(clearError());
  }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated) navigate('/');
  }, [isAuthenticated, navigate]);

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (error) dispatch(clearError());
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (loading) return;

    const nextErrors = validateLogin(form);
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) {
      dispatch(clearError());
      (nextErrors.email ? emailRef : passwordRef).current?.focus();
      return;
    }

    dispatch(loginUser({ email: form.email.trim(), password: form.password }));
  };

  return (
    <AuthLayout
      variant="login"
      kicker="Welcome back"
      title={
        <>
          Welcome back to <span className="auth-title-accent">your path.</span>
        </>
      }
      lede="Sign in to explore where your interests could lead and hear from mentors who have walked the path."
      footer={
        <>
          New to PathFinder? <Link to="/signup">Create an account</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
        <Field label="Email address" htmlFor="login-email" required error={errors.email}>
          <Input
            ref={emailRef}
            id="login-email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            placeholder="student@example.com"
            leadingIcon={Mail}
            autoComplete="email"
            inputMode="email"
            disabled={loading}
            required
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
          />
        </Field>

        <Field label="Password" htmlFor="login-password" required error={errors.password}>
          <PasswordInput
            ref={passwordRef}
            id="login-password"
            name="password"
            value={form.password}
            onChange={handleChange('password')}
            placeholder="Enter your password"
            leadingIcon={Lock}
            autoComplete="current-password"
            disabled={loading}
            required
            aria-invalid={errors.password ? 'true' : undefined}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
          />
        </Field>

        {error && (
          <Alert variant="danger" className="auth-alert">
            {error}
          </Alert>
        )}

        <Button
          type="submit"
          size="lg"
          loading={loading}
          className="auth-submit w-full"
          id="login-submit-btn"
        >
          {loading ? (
            'Signing in...'
          ) : (
            <>
              Sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
