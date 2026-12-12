import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});

describe('Frontend routing', () => {
  it('renders the application without crashing', () => {
    render(<App />);
    expect(screen.getByRole('heading')).toBeInTheDocument();
  });

  it('redirects unauthenticated users away from protected event pages', () => {
    window.history.pushState({}, '', '/events');
    render(<App />);

    expect(window.location.pathname).toBe('/login');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('shows an appropriate not-found page for unknown routes', () => {
    window.history.pushState({}, '', '/unknown-page');
    render(<App />);

    expect(screen.getByRole('heading', { name: /not found/i })).toBeInTheDocument();
  });
});
