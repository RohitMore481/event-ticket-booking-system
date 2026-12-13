import { useEffect, useState } from 'react';
import './App.css';
import './theme.css';
import { Layout } from './components/Layout';
import { getSessionUser, isAuthenticated } from './auth/session';
import { navigate } from './navigation';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { EventsPage } from './pages/EventsPage';
import { BookingsPage } from './pages/BookingsPage';
import { AdminPage } from './pages/AdminPage';
import { NotFoundPage } from './pages/NotFoundPage';

function App() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname);
    window.addEventListener('popstate', updatePath);
    return () => window.removeEventListener('popstate', updatePath);
  }, []);

  useEffect(() => {
    const protectedPaths = ['/events', '/bookings', '/admin'];
    if (protectedPaths.includes(path) && !isAuthenticated()) {
      navigate('/login');
    }
    if (path === '/admin' && getSessionUser()?.role !== 'ADMIN') {
      navigate('/events');
    }
  }, [path]);

  if (path === '/login') return <Layout><LoginPage /></Layout>;
  if (path === '/register') return <Layout><RegisterPage /></Layout>;

  if (path === '/events') {
    if (!isAuthenticated()) return <Layout><LoginPage /></Layout>;
    return <Layout><EventsPage /></Layout>;
  }
  if (path === '/bookings') {
    if (!isAuthenticated()) return <Layout><LoginPage /></Layout>;
    return <Layout><BookingsPage /></Layout>;
  }
  if (path === '/admin') {
    if (!isAuthenticated()) return <Layout><LoginPage /></Layout>;
    if (getSessionUser()?.role !== 'ADMIN') return <Layout><EventsPage /></Layout>;
    return <Layout><AdminPage /></Layout>;
  }

  if (path === '/') {
    return (
      <Layout>
        <section className="landing">
          <h1>Event Ticket Booking System</h1>
          <p className="muted">Discover events and manage your tickets.</p>
        </section>
      </Layout>
    );
  }

  return <Layout><NotFoundPage /></Layout>;
}

export default App;
