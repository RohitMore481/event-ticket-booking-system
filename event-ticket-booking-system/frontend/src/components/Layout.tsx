import type { ReactNode } from 'react';
import { clearSession, getSessionUser, isAuthenticated } from '../auth/session';
import { navigate } from '../navigation';

export function Layout({ children }: { children: ReactNode }) {
  const authenticated = isAuthenticated();
  const user = getSessionUser();

  function logout() {
    clearSession();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => navigate(authenticated ? '/events' : '/login')}>
          TicketHub
        </button>
        {authenticated && (
          <nav className="nav-links" aria-label="Primary navigation">
            <button type="button" onClick={() => navigate('/events')}>Events</button>
            <button type="button" onClick={() => navigate('/bookings')}>My bookings</button>
            {user?.role === 'ADMIN' && <button type="button" onClick={() => navigate('/admin')}>Admin</button>}
            <button className="logout-button" type="button" onClick={logout}>Logout</button>
          </nav>
        )}
      </header>
      <main className="page-content">{children}</main>
    </div>
  );
}
