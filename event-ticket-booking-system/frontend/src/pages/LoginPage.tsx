import { useState, type FormEvent } from 'react';
import { authApi, ApiError } from '../api/client';
import { saveSession } from '../auth/session';
import { navigate } from '../navigation';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (!password) nextErrors.password = 'Password is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const result = await authApi.login(email, password);
      saveSession(result.token, result.user);
      navigate('/events');
    } catch (error) {
      setErrors({ form: error instanceof ApiError ? error.message : 'Unable to sign in' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>Sign in</h1>
      <p className="muted">Access your ticket dashboard</p>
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
      <p>New here? <button className="link-button" type="button" onClick={() => navigate('/register')}>Create an account</button></p>
    </section>
  );
}
