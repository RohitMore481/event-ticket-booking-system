import type { AuthUser, UserRole } from '../types/api';

function isUserRole(value: unknown): value is UserRole {
  return value === 'ADMIN' || value === 'USER';
}

function isAuthUser(value: unknown): value is AuthUser {
  if (typeof value !== 'object' || value === null) return false;
  if (!('id' in value) || typeof value.id !== 'string') return false;
  if (!('name' in value) || typeof value.name !== 'string') return false;
  if (!('email' in value) || typeof value.email !== 'string') return false;
  if (!('role' in value) || !isUserRole(value.role)) return false;
  return true;
}

export function getSessionToken(): string | null {
  const token = localStorage.getItem('auth_token');
  return token && token.trim() ? token : null;
}

export function getSessionUser(): AuthUser | null {
  const value = localStorage.getItem('auth_user');
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isAuthUser(parsed)) {
      clearSession();
      return null;
    }
    return parsed;
  } catch {
    clearSession();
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
  sessionStorage.removeItem('auth_return_to');
}

export function isAuthenticated(): boolean {
  return getSessionToken() !== null && getSessionUser() !== null;
}
