import type { ReactNode } from 'react';

/** Centered card used by every page a logged-out visitor sees. */
export function AuthCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <p className="brand">
          <img src="/icon-192.png" alt="" width={28} height={28} /> WatchTracker
        </p>
        <h1>{title}</h1>
        {children}
        {footer && <div className="auth-footer">{footer}</div>}
      </div>
    </div>
  );
}
