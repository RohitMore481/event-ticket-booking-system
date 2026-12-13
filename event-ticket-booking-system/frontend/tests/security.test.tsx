import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { clearSession, getSessionUser } from '../src/auth/session';
import { eventsApi } from '../src/api/client';

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearSession();
  window.history.pushState({}, '', '/');
});

describe('Frontend security and reliability', () => {
  it('cleans malformed stored session metadata', () => {
    localStorage.setItem('auth_token', 'token');
    localStorage.setItem('auth_user', '{bad-json');

    expect(getSessionUser()).toBeNull();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
  });

  it('clears the session and redirects to login on 401', async () => {
    localStorage.setItem('auth_token', 'expired-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Invalid or expired token' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })));

    window.history.pushState({}, '', '/events');
    render(<App />);

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
  });

  it('does not log out on 403', async () => {
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Admin access required' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    })));

    await expect(eventsApi.create({ name: 'Test', venue: 'Hall', category: 'Test', dateTime: '2099-01-01T00:00:00.000Z', ticketPrice: 10, availableSeats: 10 })).rejects.toMatchObject({ status: 403 });
    expect(localStorage.getItem('auth_token')).toBe('valid-token');
  });

  it('allows only one rapid booking request per submission', async () => {
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));

    let resolveBooking: ((response: Response) => void) | undefined;
    const bookingResponse = new Promise<Response>((resolve) => { resolveBooking = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ events: [{
        id: 'event-1', eventCode: 'EVT-1', name: 'Rapid Event', venue: 'Hall', category: 'Test',
        dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 25, availableSeats: 5,
        createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockImplementationOnce(() => bookingResponse)
      .mockResolvedValue(new Response(JSON.stringify({ events: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/events');
    render(<App />);
    await screen.findByText('Rapid Event');

    const button = screen.getByRole('button', { name: /book tickets/i });
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(fetchMock.mock.calls.filter((call) => call[1]?.method === 'POST')).toHaveLength(1));
    resolveBooking?.(new Response(JSON.stringify({ booking: { id: 'booking-1' } }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
  });

  it('does not allow an old search response to overwrite a newer search', async () => {
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));

    let resolveFirst: ((response: Response) => void) | undefined;
    let resolveSecond: ((response: Response) => void) | undefined;
    const firstSearch = new Promise<Response>((resolve) => { resolveFirst = resolve; });
    const secondSearch = new Promise<Response>((resolve) => { resolveSecond = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ events: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockImplementationOnce(() => firstSearch)
      .mockImplementationOnce(() => secondSearch);
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/events');
    render(<App />);

    const category = await screen.findByRole('button', { name: /search/i }).then(() => screen.getByLabelText(/^category$/i));
    fireEvent.change(category, { target: { value: 'Music' } });
    fireEvent.click(screen.getByRole('button', { name: /search/i }));
    fireEvent.change(category, { target: { value: 'Technology' } });
    fireEvent.click(screen.getByRole('button', { name: /search/i }));

    resolveSecond?.(new Response(JSON.stringify({ events: [{
      id: 'event-new', eventCode: 'EVT-NEW', name: 'New Search Result', venue: 'Hall', category: 'Technology',
      dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 30, availableSeats: 4,
      createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
    }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    expect(await screen.findByText('New Search Result')).toBeInTheDocument();
    resolveFirst?.(new Response(JSON.stringify({ events: [{
      id: 'event-old', eventCode: 'EVT-OLD', name: 'Old Search Result', venue: 'Hall', category: 'Music',
      dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 20, availableSeats: 4,
      createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
    }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    await waitFor(() => expect(screen.queryByText('Old Search Result')).not.toBeInTheDocument());
    expect(screen.getByText('New Search Result')).toBeInTheDocument();
  });

  it('shows a booking API failure and releases the submission lock for retry', async () => {
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ events: [{
        id: 'event-1', eventCode: 'EVT-1', name: 'Retry Event', venue: 'Hall', category: 'Test',
        dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 25, availableSeats: 5,
        createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Seat inventory changed' }), { status: 409, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ booking: { id: 'booking-1' } }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ events: [{
        id: 'event-1', eventCode: 'EVT-1', name: 'Retry Event', venue: 'Hall', category: 'Test',
        dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 25, availableSeats: 4,
        createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z',
      }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValue(new Response(JSON.stringify({ events: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/events');
    render(<App />);
    await screen.findByText('Retry Event');

    const button = screen.getByRole('button', { name: /book tickets/i });
    fireEvent.click(button);
    expect(await screen.findByText(/seat inventory changed/i)).toBeInTheDocument();

    await waitFor(() => expect(button).not.toBeDisabled());
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByText(/booking confirmed/i)).toBeInTheDocument());
  });

  it('refreshes booking history after cancellation', async () => {
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('auth_user', JSON.stringify({ id: '1', name: 'Ada', email: 'ada@example.com', role: 'USER' }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const booking = {
      id: 'booking-1', userId: '1', eventId: 'event-1', quantity: 2, priceSnapshot: 25, totalPrice: 50,
      status: 'CONFIRMED', createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z', cancelledAt: null,
      event: { id: 'event-1', eventCode: 'EVT-1', name: 'Cancelable Event', venue: 'Hall', category: 'Test', dateTime: '2099-12-14T10:00:00.000Z', ticketPrice: 25, availableSeats: 5, createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z' },
    };
    const cancelledBooking = { ...booking, status: 'CANCELLED', cancelledAt: '2026-12-13T11:00:00.000Z' };

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ bookings: [booking] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ booking: cancelledBooking }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ bookings: [cancelledBooking] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    window.history.pushState({}, '', '/bookings');
    render(<App />);
    await screen.findByText('Cancelable Event');

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));

    await waitFor(() => expect(screen.getByText('CANCELLED')).toBeInTheDocument());
  });
});
