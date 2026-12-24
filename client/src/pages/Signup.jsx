import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Backpack, Check, GraduationCap, Lock, Mail, UserRound } from 'lucide-react';
import { registerUser, clearError } from '../store/slices/authSlice';
import { validateSignup } from '../utils/authValidation';
import AuthLayout from '../components/AuthLayout';
import PasswordInput from '../components/PasswordInput';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { Field, Input } from '../components/ui/Input';
import { ENABLE_MENTORSHIP } from '../utils/featureFlags';

const roles = [
  {
    value: false,
    label: 'Student',
    icon: Backpack,
    blurb: 'Explore careers and pathways',
  },
  {
    value: true,
    label: 'Mentor',
    icon: GraduationCap,
    blurb: 'Request approval to share videos',
  },
];

export default function Signup() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error, isAuthenticated } = useSelector((s) => s.auth);

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [requestExpert, setRequestExpert] = useState(false);
  const [errors, setErrors] = useState({});
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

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

  const selectRole = (value) => {
    setRequestExpert(value);
    if (error) dispatch(clearError());
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (loading) return;

    const nextErrors = validateSignup(form);
    setErrors(nextErrors);
    const firstInvalid = ['name', 'email', 'password'].find((field) => nextErrors[field]);
    if (firstInvalid) {
      dispatch(clearError());
      ({ name: nameRef, email: emailRef, password: passwordRef }[firstInvalid]).current?.focus();
      return;
    }

    dispatch(
      registerUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        requestExpert: ENABLE_MENTORSHIP && requestExpert,
      }),
    );
  };

  return (
    <AuthLayout
      variant="signup"
      kicker="Create your account"
      title={
        <>
          Begin where <span className="auth-title-accent">curiosity leads.</span>
        </>
      }
      lede="Set up a CareerPath account to explore career pathways and build your career roadmap."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
        <Field label="Full name" htmlFor="signup-name" required error={errors.name}>
          <Input
            ref={nameRef}
            id="signup-name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange('name')}
            placeholder="Arjun Sharma"
            leadingIcon={UserRound}
            autoComplete="name"
            disabled={loading}
            required
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'signup-name-error' : undefined}
          />
        </Field>

        <Field label="Email address" htmlFor="signup-email" required error={errors.email}>
          <Input
            ref={emailRef}
            id="signup-email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange('email')}
            placeholder="arjun@example.com"
            leadingIcon={Mail}
            autoComplete="email"
            inputMode="email"
            disabled={loading}
            required
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={errors.email ? 'signup-email-error' : undefined}
          />
        </Field>

        <Field
          label="Password"
          htmlFor="signup-password"
          required
          hint="At least 8 characters, including a letter and a number."
          error={errors.password}
        >
          <PasswordInput
            ref={passwordRef}
            id="signup-password"
            name="password"
            value={form.password}
            onChange={handleChange('password')}
            placeholder="Create a password"
            leadingIcon={Lock}
            autoComplete="new-password"
            disabled={loading}
            required
            aria-invalid={errors.password ? 'true' : undefined}
            aria-describedby={
              errors.password ? 'signup-password-error' : 'signup-password-hint'
            }
          />
        </Field>

        {ENABLE_MENTORSHIP && (
          <div className="role-select">
            <p className="role-select__label" id="role-select-label">
              I am joining as
            </p>
            <div className="role-grid" role="group" aria-labelledby="role-select-label">
              {roles.map(({ value, label, icon: Icon, blurb }) => {
                const selected = requestExpert === value;
                return (
                  <button
                    key={label}
                    type="button"
                    className="role-option"
                    id={value ? 'role-expert' : 'role-student'}
                    aria-pressed={selected}
                    onClick={() => selectRole(value)}
                    disabled={loading}
                  >
                    <span className="role-option__top">
                      <span className="role-option__icon">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      {selected && (
                        <span className="role-option__check" aria-hidden="true">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="role-option__text">
                      <strong>{label}</strong>
                      <span className="role-option__hint">{blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {requestExpert && (
              <Alert
                variant="info"
                className="role-note"
                title="Mentor access is reviewed before uploads."
              >
                After you sign up, your request will be marked pending while it is reviewed. You
                keep student access in the meantime and can upload videos only once approved.
              </Alert>
            )}
          </div>
        )}

        {error && (
          <Alert variant="danger" className="auth-alert">
            {error}
          </Alert>
        )}

        <p className="rounded-md border border-border bg-surface/60 px-3 py-2.5 text-xs leading-relaxed text-text-muted">
          Creating an account stores your name, email, a hashed password and role so you can sign in,
          save reports and manage your account. Do not reuse a password from another site. Read the{' '}
          <Link to="/privacy" className="font-medium text-coral underline decoration-coral/50 underline-offset-2 hover:text-text-primary">
            Privacy Notice
          </Link>{' '}
          for how AI requests are processed, how long data is kept and how to delete it.
        </p>

        <Button
          type="submit"
          size="lg"
          loading={loading}
          className="auth-submit w-full"
          id="signup-submit-btn"
        >
          {loading ? (
            'Creating account...'
          ) : (
            <>
              Create account
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
