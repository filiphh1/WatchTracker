import { NavLink, Outlet } from 'react-router';
import { useRealtime } from '../lib/realtime';
import { ToastProvider } from './Toast';

const tabs = [
  { to: '/', label: 'Home', icon: '🏠', end: true },
  { to: '/shows', label: 'Shows', icon: '📺', end: false },
  { to: '/movies', label: 'Movies', icon: '🎞️', end: false },
  { to: '/profile', label: 'Profile', icon: '👤', end: false },
];

/** Logged-in layout: page content plus the bottom tab bar (mobile-first, iPhone safe areas). */
export function AppLayout() {
  const connection = useRealtime();
  return (
    <ToastProvider>
      <div className="app">
        {connection === 'reconnecting' && (
          <div className="connection-banner" role="status">
            Connection lost — reconnecting…
          </div>
        )}
        <main className="app-main">
          <Outlet />
        </main>
        <nav className="tab-bar" aria-label="Main">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className="tab">
              <span aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </ToastProvider>
  );
}
