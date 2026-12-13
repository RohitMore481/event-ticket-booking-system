import { useState, type FormEvent } from 'react';
import { authApi, ApiError } from '../api/client';
import { navigate } from '../navigation';

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: typeof errors = {};
    if (!name.trim()) nextErrors.name = 'Name is required';
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (!password) nextErrors.password = 'Password is required';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await authApi.register(name, email, password);
      navigate('/login');
    } catch (error) {
      if (error instanceof ApiError && error.details.length > 0) {
        const fieldErrors: typeof errors = {};
        for (const detail of error.details) {
          if (detail.path === 'name') fieldErrors.name = detail.message;
          if (detail.path === 'email') fieldErrors.email = detail.message;
          if (detail.path === 'password') fieldErrors.password = detail.message;
        }
        setErrors(fieldErrors);
      } else {
        setErrors({ form: error instanceof ApiError ? error.message : 'Unable to create account' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="auth-card">
      <div className="auth-card-header">
        <span className="auth-kicker">Join TicketHub</span>
        <h1>Create account</h1>
        <p className="muted">Register for event ticket booking</p>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="name">Name</label>
        <input id="name" value={name} onChange={(event) => setName(event.target.value)} />
        {errors.name && <p className="field-error">{errors.name}</p>}

        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        {errors.email && <p className="field-error">{errors.email}</p>}

        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        {errors.password && <p className="field-error">{errors.password}</p>}

        {errors.form && <p className="alert alert-error" role="alert">{errors.form}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Creating…' : 'Create account'}</button>
      </form>
      <div className="auth-footer"><span>Already registered?</span> <button className="link-button" type="button" onClick={() => navigate('/login')}>Sign in</button></div>
    </section>
  );
}
