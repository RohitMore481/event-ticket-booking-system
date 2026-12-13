import type { AuthUser, Booking, Event } from '../types/api';
import { clearSession } from '../auth/session';
import { navigate } from '../navigation';

const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
  ?? 'http://localhost:3000/api';

interface ErrorDetail {
  path: string;
  message: string;
}

interface ErrorBody {
  error?: unknown;
  message?: unknown;
  details?: unknown;
}

export class ApiError extends Error {
  status: number;
  details: ErrorDetail[];

  constructor(message: string, status: number, details: ErrorDetail[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function isErrorDetail(value: unknown): value is ErrorDetail {
  if (typeof value !== 'object' || value === null) return false;
  return 'path' in value && typeof value.path === 'string'
    && 'message' in value && typeof value.message === 'string';
}

function handleUnauthorized(): void {
  const path = window.location.pathname;
  if (path !== '/login' && path !== '/register') {
    const destination = `${path}${window.location.search}${window.location.hash}`;
    if (/^\/[a-zA-Z0-9/?#=&._-]*$/.test(destination)) {
      sessionStorage.setItem('auth_return_to', destination);
    }
  }
  clearSession();
  if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
    navigate('/login');
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token');
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Unable to reach the server', 0);
  }

  if (response.status === 204) return undefined as T;

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = { error: 'Unexpected server response' };
  }

  if (!response.ok) {
    const errorBody: ErrorBody = typeof body === 'object' && body !== null ? body as ErrorBody : {};
    const rawDetails = Array.isArray(errorBody.details) ? errorBody.details : [];
    const details = rawDetails.filter(isErrorDetail);
    const message = typeof errorBody.error === 'string'
      ? errorBody.error
      : typeof errorBody.message === 'string'
        ? errorBody.message
        : 'Request failed';

    if (response.status === 401) handleUnauthorized();
    throw new ApiError(message, response.status, details);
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
  list: (options: RequestInit = {}) => request<{ events: Event[] }>('/events', options),
  search: (params: URLSearchParams, options: RequestInit = {}) => request<{ events: Event[] }>(`/events/search${params.size ? `?${params}` : ''}`, options),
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
  list: (options: RequestInit = {}) => request<{ bookings: Booking[] }>('/bookings', options),
  cancel: (bookingId: string) => request<{ booking: Booking }>(`/bookings/${bookingId}/cancel`, { method: 'POST' }),
};
