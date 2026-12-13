import { useEffect, useState } from 'react';
import { ApiError, bookingsApi, eventsApi } from '../api/client';
import type { Booking } from '../types/api';

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState<Record<string, boolean>>({});

  async function loadBookings() {
    setLoading(true);
    setError('');
    try {
      const result = await bookingsApi.list();
      setBookings(result.bookings);
    } catch (loadError) {
      setError(loadError instanceof ApiError ? loadError.message : 'Unable to load bookings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadBookings(); }, []);

  async function cancel(booking: Booking) {
    setCancelling((current) => ({ ...current, [booking.id]: true }));
    setError('');
    try {
      await bookingsApi.cancel(booking.id);
      await loadBookings();
      await eventsApi.list();
    } catch (cancelError) {
      setError(cancelError instanceof ApiError ? cancelError.message : 'Unable to cancel booking');
    } finally {
      setCancelling((current) => ({ ...current, [booking.id]: false }));
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Tickets</p><h1>My bookings</h1></div><button className="secondary-button" type="button" onClick={() => void loadBookings()}>Refresh</button></div>
      {loading && <p className="state-message">Loading bookings…</p>}
      {!loading && error && <p className="alert alert-error" role="alert">{error}</p>}
      {!loading && !error && bookings.length === 0 && <p className="state-message">You have no bookings yet.</p>}
      <div className="booking-list">
        {bookings.map((booking) => {
          const eventStarted = booking.event ? new Date(booking.event.dateTime).getTime() <= Date.now() : false;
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
