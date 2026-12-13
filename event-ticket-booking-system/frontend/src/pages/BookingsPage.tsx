import { useEffect, useRef, useState } from 'react';
import { ApiError, bookingsApi } from '../api/client';
import type { Booking } from '../types/api';

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState<Record<string, boolean>>({});
  const [now] = useState(() => Date.now());
  const requestSequence = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const cancellationLocks = useRef<Set<string>>(new Set());

  async function loadBookings() {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const result = await bookingsApi.list({ signal: controller.signal });
      if (sequence === requestSequence.current) setBookings(Array.isArray(result.bookings) ? result.bookings : []);
    } catch (loadError) {
      if (!isAbortError(loadError) && sequence === requestSequence.current) {
        setError(loadError instanceof ApiError ? loadError.message : 'Unable to load bookings');
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        setError('');
        try {
          const result = await bookingsApi.list({ signal: controller.signal });
          if (sequence === requestSequence.current) setBookings(Array.isArray(result.bookings) ? result.bookings : []);
        } catch (loadError) {
          if (!isAbortError(loadError) && sequence === requestSequence.current) {
            setError(loadError instanceof ApiError ? loadError.message : 'Unable to load bookings');
          }
        } finally {
          if (sequence === requestSequence.current) setLoading(false);
        }
      })();
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
      requestSequence.current += 1;
      controller.abort();
    };
  }, []);

  async function cancel(booking: Booking) {
    if (cancellationLocks.current.has(booking.id)) return;
    cancellationLocks.current.add(booking.id);
    setCancelling((current) => ({ ...current, [booking.id]: true }));
    setError('');
    try {
      await bookingsApi.cancel(booking.id);
      await loadBookings();
    } catch (cancelError) {
      setError(cancelError instanceof ApiError ? cancelError.message : 'Unable to cancel booking');
    } finally {
      cancellationLocks.current.delete(booking.id);
      setCancelling((current) => ({ ...current, [booking.id]: false }));
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Tickets</p><h1>My bookings</h1><p className="page-description">Review upcoming plans and manage cancellations.</p></div><button className="secondary-button refresh-button" type="button" onClick={() => void loadBookings()}>Refresh</button></div>
      {loading && <p className="state-message">Loading bookings…</p>}
      {!loading && error && <p className="alert alert-error" role="alert">{error}</p>}
      {!loading && !error && bookings.length === 0 && <div className="empty-state"><span className="empty-state-icon" aria-hidden="true">TK</span><h2>You have no bookings yet</h2><p>Browse upcoming events to reserve your first tickets.</p></div>}
      <div className="booking-list">
        {bookings.map((booking) => {
          const eventStarted = booking.event ? new Date(booking.event.dateTime).getTime() <= now : false;
          const cancellable = booking.status === 'CONFIRMED' && !eventStarted;
          return (
            <article className="booking-card" key={booking.id}>
              <div>
                <span className={booking.status === 'CONFIRMED' ? 'status status-open' : 'status status-unavailable'}>{booking.status}</span>
                <h2>{booking.event?.name ?? 'Event unavailable'}</h2>
                <p className="muted">{booking.event?.venue ?? ''}</p>
              </div>
              <dl className="booking-details">
                <div><dt>Tickets</dt><dd>{booking.quantity}</dd></div>
                <div><dt>Price snapshot</dt><dd>${booking.priceSnapshot.toFixed(2)}</dd></div>
                <div><dt>Total</dt><dd>${booking.totalPrice.toFixed(2)}</dd></div>
                <div><dt>Booked</dt><dd>{new Date(booking.createdAt).toLocaleString()}</dd></div>
              </dl>
              {booking.status === 'CONFIRMED' && (
                <button className="danger-button" type="button" disabled={!cancellable || cancelling[booking.id]}
                  onClick={() => { if (window.confirm('Cancel this booking?')) void cancel(booking); }}>
                  {cancellable ? (cancelling[booking.id] ? 'Cancelling…' : 'Cancel booking') : 'Cancellation unavailable'}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
