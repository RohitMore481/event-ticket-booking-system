import { useState, type FormEvent } from 'react';
import { authApi, ApiError } from '../api/client';
import { saveSession } from '../auth/session';
import { consumeReturnDestination, navigate } from '../navigation';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: typeof errors = {};
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (!password) nextErrors.password = 'Password is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await authApi.login(email, password);
      saveSession(result.token, result.user);
      navigate(consumeReturnDestination() ?? '/events');
    } catch (error) {
      if (error instanceof ApiError && error.details.length > 0) {
        const fieldErrors: typeof errors = {};
        for (const detail of error.details) {
          if (detail.path === 'email') fieldErrors.email = detail.message;
          if (detail.path === 'password') fieldErrors.password = detail.message;
        }
        setErrors(fieldErrors);
      } else {
        setErrors({ form: error instanceof ApiError ? error.message : 'Unable to sign in' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-card">
      <div className="auth-card-header">
        <span className="auth-kicker">Welcome back</span>
        <h1>Sign in</h1>
        <p className="muted">Access your TicketHub dashboard</p>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        {errors.email && <p className="field-error">{errors.email}</p>}

        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        {errors.password && <p className="field-error">{errors.password}</p>}

        {errors.form && <p className="alert alert-error" role="alert">{errors.form}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="auth-footer"><span>New here?</span> <button className="link-button" type="button" onClick={() => navigate('/register')}>Create an account</button></div>
    </section>
  );
}
