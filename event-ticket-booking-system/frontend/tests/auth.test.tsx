import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Authentication UI', () => {
  it('renders login form fields', () => {
    window.history.pushState({}, '', '/login');
    render(<App />);

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('renders registration fields', () => {
    window.history.pushState({}, '', '/register');
    render(<App />);

    expect(screen.getByRole('heading', { name: /create account|register/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it('displays validation errors for invalid login submission', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('displays validation errors for invalid registration submission', async () => {
    window.history.pushState({}, '', '/register');
    render(<App />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /create account|register/i }));

    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('performs successful login and stores the authenticated session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      token: 'test-jwt',
      user: { id: '1', name: 'Ada Lovelace', email: 'ada@example.com', role: 'USER' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));

    window.history.pushState({}, '', '/login');
    render(<App />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/password/i), 'SecurePass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(window.location.pathname).toBe('/events'));
    expect(localStorage.getItem('auth_token')).toBe('test-jwt');
  });

  it('displays a useful failed-login error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'Invalid email or password',
    }), { status: 401, headers: { 'Content-Type': 'application/json' } })));

    window.history.pushState({}, '', '/login');
    render(<App />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();
  });

  it('displays backend Zod field validation errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: 'Validation failed',
      details: [{ path: 'email', message: 'A valid email is required' }],
    }), { status: 400, headers: { 'Content-Type': 'application/json' } })));

    window.history.pushState({}, '', '/login');
    render(<App />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/email/i), 'bad@example.com');
    await user.type(screen.getByLabelText(/password/i), 'SecurePass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/valid email is required/i)).toBeInTheDocument();
  });

  it('logout clears the authenticated session', async () => {
    localStorage.setItem('auth_token', 'test-jwt');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    window.history.pushState({}, '', '/events');
    render(<App />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /logout/i }));

    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(window.location.pathname).toBe('/login');
  });
});
