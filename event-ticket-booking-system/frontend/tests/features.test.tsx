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
  window.history.pushState({}, '', '/');
});

describe('Event and admin features', () => {
  it('shows upcoming events and sold-out status', async () => {
    localStorage.setItem('auth_token', 'test-jwt');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      events: [{
        id: 'event-1', eventCode: 'EVT-1', name: 'Tech Summit', venue: 'Convention Hall',
        category: 'Technology', dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 49.99,
        availableSeats: 0, createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
      }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));

    window.history.pushState({}, '', '/events');
    render(<App />);

    expect(await screen.findByText('Tech Summit')).toBeInTheDocument();
    expect(screen.getByText(/sold out/i)).toBeInTheDocument();
  });

  it('submits a positive whole ticket quantity', async () => {
    localStorage.setItem('auth_token', 'test-jwt');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ events: [{
        id: 'event-1', eventCode: 'EVT-1', name: 'Future Concert', venue: 'Arena', category: 'Music',
        dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 25, availableSeats: 5,
        createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ booking: { id: 'booking-1' } }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/events');
    render(<App />);

    await screen.findByText('Future Concert');
    const quantity = screen.getByLabelText(/ticket quantity/i);
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2');
    await userEvent.click(screen.getByRole('button', { name: /book tickets/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls[1]?.[1]).toEqual(expect.objectContaining({ method: 'POST' }));
  });

  it('denies users access to the admin page', () => {
    localStorage.setItem('auth_token', 'test-jwt');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    window.history.pushState({}, '', '/admin');

    render(<App />);

    expect(window.location.pathname).toBe('/events');
  });
});
