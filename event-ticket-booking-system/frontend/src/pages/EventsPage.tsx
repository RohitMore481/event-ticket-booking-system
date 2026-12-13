import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, bookingsApi, eventsApi } from '../api/client';
import type { Event } from '../types/api';

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export function EventsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [now] = useState(() => Date.now());
  const requestSequence = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const bookingLocks = useRef<Set<string>>(new Set());

  async function loadEvents(search = false) {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      if (!search) {
        const result = await eventsApi.list({ signal: controller.signal });
        if (sequence === requestSequence.current) setEvents(Array.isArray(result.events) ? result.events : []);
      } else {
        const params = new URLSearchParams();
        if (name) params.set('name', name);
        if (venue) params.set('venue', venue);
        if (category) params.set('category', category);
        if (startDate) params.set('startDate', new Date(startDate).toISOString());
        if (endDate) params.set('endDate', new Date(endDate).toISOString());
        if (minPrice) params.set('minPrice', minPrice);
        if (maxPrice) params.set('maxPrice', maxPrice);
        const result = await eventsApi.search(params, { signal: controller.signal });
        if (sequence === requestSequence.current) setEvents(Array.isArray(result.events) ? result.events : []);
      }
    } catch (loadError) {
      if (!isAbortError(loadError) && sequence === requestSequence.current) {
        setError(loadError instanceof ApiError ? loadError.message : 'Unable to load events');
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
          const result = await eventsApi.list({ signal: controller.signal });
          if (sequence === requestSequence.current) setEvents(Array.isArray(result.events) ? result.events : []);
        } catch (loadError) {
          if (!isAbortError(loadError) && sequence === requestSequence.current) {
            setError(loadError instanceof ApiError ? loadError.message : 'Unable to load events');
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

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadEvents(true);
  }

  function availability(event: Event): 'SOLD OUT' | 'BOOKING CLOSED' | 'AVAILABLE' {
    if (event.availableSeats === 0) return 'SOLD OUT';
    if (new Date(event.dateTime).getTime() <= now) return 'BOOKING CLOSED';
    return 'AVAILABLE';
  }

  async function book(event: Event) {
    if (bookingLocks.current.has(event.id)) return;

    const quantity = quantities[event.id] ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1) {
      setMessages((current) => ({ ...current, [event.id]: 'Quantity must be a positive whole number' }));
      return;
    }
    if (quantity > event.availableSeats) {
      setMessages((current) => ({ ...current, [event.id]: 'Quantity exceeds available seats' }));
      return;
    }

    bookingLocks.current.add(event.id);
    setSubmitting((current) => ({ ...current, [event.id]: true }));
    setMessages((current) => ({ ...current, [event.id]: '' }));
    try {
      await bookingsApi.create(event.id, quantity);
      setMessages((current) => ({ ...current, [event.id]: 'Booking confirmed' }));
      await loadEvents(Boolean(name || venue || category || startDate || endDate || minPrice || maxPrice));
    } catch (bookingError) {
      setMessages((current) => ({ ...current, [event.id]: bookingError instanceof ApiError ? bookingError.message : 'Unable to create booking' }));
    } finally {
      bookingLocks.current.delete(event.id);
      setSubmitting((current) => ({ ...current, [event.id]: false }));
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div><p className="eyebrow">Discover</p><h1>Upcoming events</h1><p className="page-description">Find an event and reserve your seats.</p></div>
        <button className="secondary-button refresh-button" type="button" onClick={() => void loadEvents(false)}>Refresh</button>
      </div>

      <form className="filters" onSubmit={applyFilters}>
        <div className="filter-heading"><div><span className="section-kicker">Search</span><h2>Filter events</h2></div></div>
        <label>Event name<input value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Venue<input value={venue} onChange={(event) => setVenue(event.target.value)} /></label>
        <label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
        <label>Start date<input type="datetime-local" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>End date<input type="datetime-local" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <label>Minimum price<input type="number" min="0" step="0.01" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} /></label>
        <label>Maximum price<input type="number" min="0" step="0.01" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label>
        <button className="primary-button filter-button" type="submit">Search</button>
      </form>

      {loading && <p className="state-message">Loading events…</p>}
      {!loading && error && <p className="alert alert-error" role="alert">{error}</p>}
      {!loading && !error && events.length === 0 && <div className="empty-state"><span className="empty-state-icon" aria-hidden="true">EV</span><h2>No upcoming events found</h2><p>Try adjusting your filters or refresh to check again.</p></div>}

      <div className="event-grid">
        {events.map((event) => {
          const state = availability(event);
          const quantity = quantities[event.id] ?? 1;
          return (
            <article className="event-card" key={event.id}>
              <div className="event-card-header">
                <span className="category-badge">{event.category}</span>
                <span className={state === 'AVAILABLE' ? 'status status-open' : 'status status-unavailable'}>{state}</span>
              </div>
              <h2>{event.name}</h2>
              <p className="muted">{event.venue}</p>
              <dl className="event-details">
                <div><dt>Date</dt><dd>{new Date(event.dateTime).toLocaleString()}</dd></div>
                <div><dt>Price</dt><dd>${event.ticketPrice.toFixed(2)}</dd></div>
                <div><dt>Seats</dt><dd>{event.availableSeats}</dd></div>
              </dl>
              {state === 'AVAILABLE' && (
                <div className="booking-controls">
                  <label htmlFor={`quantity-${event.id}`}>Ticket quantity</label>
                  <input id={`quantity-${event.id}`} type="number" min="1" step="1" max={event.availableSeats}
                    value={quantity} onChange={(change) => setQuantities((current) => ({ ...current, [event.id]: Number(change.target.value) }))} />
                  <p className="estimated-total">Estimated total: ${(event.ticketPrice * (Number.isFinite(quantity) ? quantity : 0)).toFixed(2)}</p>
                  <button className="primary-button" type="button" disabled={submitting[event.id]} onClick={() => void book(event)}>
                    {submitting[event.id] ? 'Booking…' : 'Book tickets'}
                  </button>
                </div>
              )}
              {messages[event.id] && <p className={messages[event.id] === 'Booking confirmed' ? 'alert alert-success' : 'alert alert-error'} role="status">{messages[event.id]}</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
