import type { AuthUser, Booking, Event } from '../types/api';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
  ?? 'http://localhost:3000/api';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token');
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => ({ error: 'Unexpected server response' })) as
    | T
    | { error?: string; message?: string };

  if (!response.ok) {
    const errorBody = body as { error?: string; message?: string };
    throw new ApiError(errorBody.error ?? errorBody.message ?? 'Request failed', response.status);
  }
  return body as T;
}

export const authApi = {
  login: (email: string, password: string) => request<{ token: string; user: AuthUser }>('/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password }),
  }),
  register: (name: string, email: string, password: string) => request<{ user: AuthUser }>('/auth/register', {
    method: 'POST', body: JSON.stringify({ name, email, password }),
  }),
};

export const eventsApi = {
  list: () => request<{ events: Event[] }>('/events'),
  search: (params: URLSearchParams) => request<{ events: Event[] }>(`/events/search${params.size ? `?${params}` : ''}`),
  create: (input: { name: string; venue: string; category: string; dateTime: string; ticketPrice: number; availableSeats: number }) =>
    request<{ event: Event }>('/events', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: Partial<{ eventCode: string; name: string; venue: string; category: string; dateTime: string; ticketPrice: number; availableSeats: number }>) =>
    request<{ event: Event }>(`/events/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  delete: (id: string) => request<void>(`/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: string, seats: number) => request<{ event: Event }>(`/events/${id}/add-seats`, { method: 'POST', body: JSON.stringify({ seats }) }),
};

export const bookingsApi = {
  create: (eventId: string, quantity: number) => request<{ booking: Booking }>('/bookings', {
    method: 'POST', body: JSON.stringify({ eventId, quantity }),
  }),
  list: () => request<{ bookings: Booking[] }>('/bookings'),
  cancel: (bookingId: string) => request<{ booking: Booking }>(`/bookings/${bookingId}/cancel`, { method: 'POST' }),
};
