import type { AuthUser } from '../types/api';

export function getSessionToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function getSessionUser(): AuthUser | null {
  const value = localStorage.getItem('auth_user');
  if (!value) return null;
  try {
    return JSON.parse(value) as AuthUser;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: AuthUser): void {
  localStorage.setItem('auth_token', token);
  localStorage.setItem('auth_user', JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
}

export function isAuthenticated(): boolean {
  return getSessionToken() !== null;
}
