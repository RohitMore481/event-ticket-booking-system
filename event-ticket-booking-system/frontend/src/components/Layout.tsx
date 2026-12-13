import type { ReactNode } from 'react';
import { clearSession, getSessionUser, isAuthenticated } from '../auth/session';
import { navigate } from '../navigation';

export function Layout({ children }: { children: ReactNode }) {
  const authenticated = isAuthenticated();
  const user = getSessionUser();
  const activePath = window.location.pathname;

  function logout() {
    clearSession();
    navigate('/login');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" aria-label="TicketHub home" onClick={() => navigate(authenticated ? '/events' : '/login')}>
          <span className="brand-mark" aria-hidden="true">T</span>
          <span>TicketHub</span>
        </button>
        {authenticated && (
          <nav className="nav-links" aria-label="Primary navigation">
            <button className={activePath === '/events' ? 'nav-link active' : 'nav-link'} type="button" aria-current={activePath === '/events' ? 'page' : undefined} onClick={() => navigate('/events')}>Events</button>
            <button className={activePath === '/bookings' ? 'nav-link active' : 'nav-link'} type="button" aria-current={activePath === '/bookings' ? 'page' : undefined} onClick={() => navigate('/bookings')}>My bookings</button>
            {user?.role === 'ADMIN' && <button className={activePath === '/admin' ? 'nav-link active' : 'nav-link'} type="button" aria-current={activePath === '/admin' ? 'page' : undefined} onClick={() => navigate('/admin')}>Admin</button>}
            <button className="logout-button" type="button" onClick={logout}>Logout</button>
          </nav>
        )}
      </header>
      <main className="page-content">{children}</main>
    </div>
  );
}
