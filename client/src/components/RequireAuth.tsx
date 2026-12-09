import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { useMe } from '../api/auth';
import { saveLists } from '../lib/device-cache';
import { safeNext } from '../lib/safeNext';

/** Route guard: shows the child routes only to a logged-in user, otherwise goes to /login. */
export function RequireAuth() {
  const { data: user, isPending, isError, refetch } = useMe();
  const location = useLocation();
  useDeviceLists(user?.id);

  if (isPending)
    return (
      <div className="center-screen" aria-busy="true">
        Loading…
      </div>
    );
  if (isError)
    return (
      <div className="center-screen">
        <p>Cannot reach the server.</p>
        <button className="btn" onClick={() => void refetch()}>
          Try again
        </button>
      </div>
    );
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <Outlet />;
}

/** Keeps the device's copy of the user's lists up to date (it is put back by useMe/useLogin). */
function useDeviceLists(userId: number | undefined) {
  const qc = useQueryClient();
  useEffect(() => (userId === undefined ? undefined : saveLists(qc, userId)), [qc, userId]);
}

/** The opposite: login/register pages send a logged-in user (also right after login) to "?next=" or home. */
export function GuestOnly() {
  const { data: user, isPending } = useMe();
  const [params] = useSearchParams();
  if (isPending)
    return (
      <div className="center-screen" aria-busy="true">
        Loading…
      </div>
    );
  return user ? <Navigate to={safeNext(params.get('next'))} replace /> : <Outlet />;
}
