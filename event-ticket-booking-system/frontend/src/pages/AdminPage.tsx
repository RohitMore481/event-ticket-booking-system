import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, eventsApi } from '../api/client';
import type { Event } from '../types/api';

const emptyForm = { name: '', venue: '', category: '', dateTime: '', ticketPrice: '', availableSeats: '' };

export function AdminPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        setError('');
        try {
          const result = await eventsApi.list();
          setEvents(result.events);
        } catch (loadError) {
          setError(loadError instanceof ApiError ? loadError.message : 'Unable to load events');
        } finally {
          setLoading(false);
        }
      })();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  async function loadEvents() {
    setLoading(true);
    setError('');
    try {
      const result = await eventsApi.list();
      setEvents(result.events);
    } catch (loadError) {
      setError(loadError instanceof ApiError ? loadError.message : 'Unable to load events');
    } finally {
      setLoading(false);
    }
  }

  function edit(event: Event) {
    setEditingId(event.id);
    const date = new Date(event.dateTime);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setForm({ name: event.name, venue: event.venue, category: event.category, dateTime: localDate, ticketPrice: String(event.ticketPrice), availableSeats: String(event.availableSeats) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const ticketPrice = Number(form.ticketPrice);
    const availableSeats = Number(form.availableSeats);
    if (!form.name.trim() || !form.venue.trim() || !form.category.trim() || !form.dateTime) {
      setError('Name, venue, category, and date/time are required');
      return;
    }
    if (!Number.isFinite(ticketPrice) || ticketPrice < 0 || !Number.isInteger(availableSeats) || availableSeats < 0) {
      setError('Ticket price and available seats must be valid non-negative values');
      return;
    }

    setSubmitting(true);
    try {
      const input = { name: form.name, venue: form.venue, category: form.category, dateTime: new Date(form.dateTime).toISOString(), ticketPrice, availableSeats };
      if (editingId) await eventsApi.update(editingId, input);
      else await eventsApi.create(input);
      setForm(emptyForm);
      setEditingId(null);
      await loadEvents();
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.message : 'Unable to save event');
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(event: Event) {
    if (!window.confirm(`Delete ${event.name}?`)) return;
    setError('');
    try {
      await eventsApi.delete(event.id);
      await loadEvents();
    } catch (deleteError) {
      setError(deleteError instanceof ApiError ? deleteError.message : 'Unable to delete event');
    }
  }

  async function addSeats(event: Event) {
    const entered = window.prompt('Number of seats to add', '1');
    if (entered === null) return;
    const seats = Number(entered);
    if (!Number.isInteger(seats) || seats < 1) {
      setError('Seats to add must be a positive whole number');
      return;
    }
    try {
      await eventsApi.addSeats(event.id, seats);
      await loadEvents();
    } catch (seatError) {
      setError(seatError instanceof ApiError ? seatError.message : 'Unable to add seats');
    }
  }

  return (
    <section>
      <div className="page-heading"><div><p className="eyebrow">Administration</p><h1>Event management</h1><p className="page-description">Create, update, and maintain the event catalog.</p></div></div>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <form className="admin-form" onSubmit={submit}>
        <h2>{editingId ? 'Update event' : 'Create event'}</h2>
        <label>Name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label>
        <label>Venue<input value={form.venue} onChange={(event) => setForm((current) => ({ ...current, venue: event.target.value }))} /></label>
        <label>Category<input value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} /></label>
        <label>Date and time<input type="datetime-local" value={form.dateTime} onChange={(event) => setForm((current) => ({ ...current, dateTime: event.target.value }))} /></label>
        <label>Ticket price<input type="number" min="0" step="0.01" value={form.ticketPrice} onChange={(event) => setForm((current) => ({ ...current, ticketPrice: event.target.value }))} /></label>
        <label>Available seats<input type="number" min="0" step="1" value={form.availableSeats} onChange={(event) => setForm((current) => ({ ...current, availableSeats: event.target.value }))} /></label>
        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Saving…' : editingId ? 'Update event' : 'Create event'}</button>
          {editingId && <button className="secondary-button" type="button" onClick={() => { setEditingId(null); setForm(emptyForm); }}>Cancel edit</button>}
        </div>
      </form>

      <div className="section-heading"><div><span className="section-kicker">Catalog</span><h2>Managed events</h2></div></div>
      {loading ? <p className="state-message">Loading events…</p> : (
        <div className="event-grid">
          {events.map((event) => (
            <article className="event-card" key={event.id}>
              <h2>{event.name}</h2>
              <p className="muted">{event.venue} · {event.category}</p>
              <p>{new Date(event.dateTime).toLocaleString()}</p>
              <p>${event.ticketPrice.toFixed(2)} · {event.availableSeats} seats</p>
              <div className="admin-actions">
                <button className="secondary-button" type="button" onClick={() => edit(event)}>Edit</button>
                <button className="secondary-button" type="button" onClick={() => void addSeats(event)}>Add seats</button>
                <button className="danger-button" type="button" onClick={() => void remove(event)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
