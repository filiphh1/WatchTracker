// Logged-in layout: a header with the page title (it turns to glass when content scrolls under it),
// the page, and a floating "Liquid Glass" tab bar whose highlight slides to the active tab.
import { CircleUser, Clapperboard, House, Tv, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useRealtime } from '../lib/realtime';

const tabs: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/shows', label: 'Shows', icon: Tv },
  { to: '/movies', label: 'Movies', icon: Clapperboard },
  { to: '/profile', label: 'Profile', icon: CircleUser },
];

function activeTab(pathname: string): number {
  if (pathname === '/') return 0;
  return tabs.findIndex((t, i) => i > 0 && pathname.startsWith(t.to));
}

export function AppLayout() {
  const connection = useRealtime();
  const { pathname } = useLocation();
  const active = activeTab(pathname);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  return (
    <div className="app">
      {connection === 'reconnecting' && (
        <div className="connection-banner glass" role="status">
          Connection lost — reconnecting…
        </div>
      )}
      {/* The title page has its own floating back button instead of a header. */}
      {active >= 0 && (
        <header className={`app-header ${scrolled ? 'glass scrolled' : ''}`}>
          <h1>{tabs[active]!.label}</h1>
        </header>
      )}
      <main className="app-main">
        <Outlet />
      </main>
      <nav className="tab-bar glass" aria-label="Main">
        {active >= 0 && (
          <span
            className="tab-indicator"
            aria-hidden="true"
            style={{ transform: `translateX(${active * 100}%)` }}
          />
        )}
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className="tab">
            <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
