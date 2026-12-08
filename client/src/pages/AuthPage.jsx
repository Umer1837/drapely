import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Spinner } from '../components/Feedback.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** FR-03, checked in the browser for quick feedback; the server checks again (NFR-07). */
function passwordProblem(password) {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Za-z]/.test(password)) return 'Password must contain at least one letter.';
  if (!/\d/.test(password)) return 'Password must contain at least one digit.';
  return null;
}

function Field({ id, label, error, hint, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className={`input ${error ? 'input-error' : ''}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** UI-02 Login / Register: one card with two tabs and inline validation (UC-01, UC-02). */
export default function AuthPage() {
  const [params, setParams] = useSearchParams();
  const mode = params.get('mode') === 'register' ? 'register' : 'login';
  const next = params.get('next');
  const { user, ready, login, register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setErrors({});
    setFormError(null);
  }, [mode]);

  if (ready && user && !submitting) return <Navigate to={user.dashboardRoute ?? '/'} replace />;

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const validate = () => {
    const found = {};
    if (mode === 'register' && !form.fullName.trim()) found.fullName = 'Please enter your full name.';
    if (!form.email.trim()) found.email = 'Please enter your email address.';
    else if (!EMAIL.test(form.email.trim())) found.email = 'Please enter a valid email address.';
    if (!form.password) found.password = mode === 'register' ? 'Please enter a password.' : 'Please enter your password.';
    else if (mode === 'register') {
      const problem = passwordProblem(form.password);
      if (problem) found.password = problem;
    }
    return found;
  };

  const submit = async (event) => {
    event.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const signedIn =
        mode === 'register'
          ? await register({ fullName: form.fullName.trim(), email: form.email.trim(), password: form.password })
          : await login({ email: form.email.trim(), password: form.password });
      // Customers go Home (or back where they were); Administrators go to the dashboard.
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
      navigate(signedIn.role === 'admin' ? signedIn.dashboardRoute : safeNext ?? signedIn.dashboardRoute, { replace: true });
    } catch (error) {
      setSubmitting(false);
      const field = error.fields?.[0];
      if (field && ['fullName', 'email', 'password'].includes(field)) {
        setErrors({ [field]: error.message });
      } else if (error.code === 'CONFLICT') {
        setErrors({ email: error.message }); // UC-01 3a: the name stays filled in
      } else {
        setFormError(error.message);
      }
    }
  };

  const switchMode = (target) => {
    const nextParams = new URLSearchParams(params);
    if (target === 'register') nextParams.set('mode', 'register');
    else nextParams.delete('mode');
    setParams(nextParams, { replace: true });
  };

  return (
    <div className="page flex justify-center py-12 sm:py-16">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="grid grid-cols-2 rounded-full bg-sand p-1" role="tablist" aria-label="Account">
          {['login', 'register'].map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={mode === tab}
              onClick={() => switchMode(tab)}
              className={`rounded-full py-2 text-sm font-semibold transition-colors ${mode === tab ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'}`}
            >
              {tab === 'login' ? 'Log in' : 'Create account'}
            </button>
          ))}
        </div>

        <h1 className="mt-7 text-2xl font-semibold">{mode === 'login' ? 'Welcome back' : 'Join Drapely'}</h1>
        <p className="mt-1 text-sm text-muted">
          {mode === 'login' ? 'Log in to see your wishlist, recommendations and try-ons.' : 'Save favourites, get picks in your size and try clothes on.'}
        </p>

        {formError && (
          <div role="alert" className="mt-5 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
            {formError}
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
          {mode === 'register' && (
            <Field id="fullName" label="Full name" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} maxLength={100} />
          )}
          <Field id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} maxLength={255} />
          <Field
            id="password"
            label="Password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={set('password')}
            error={errors.password}
            hint={mode === 'register' ? 'At least 8 characters, with a letter and a digit.' : undefined}
            maxLength={72}
          />
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting && <Spinner className="h-4 w-4" />}
            {mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === 'login' ? 'New to Drapely? ' : 'Already have an account? '}
          <button type="button" className="font-semibold text-ink underline" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Create an account' : 'Log in'}
          </button>
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          <Link to="/catalogue" className="hover:text-ink">
            Continue browsing as a guest
          </Link>
        </p>
      </div>
    </div>
  );
}
