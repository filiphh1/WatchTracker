import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMe, useVerifyEmail } from '../../api/auth';
import { FormMessage } from '../../components/Field';
import { AuthCard } from './AuthCard';

/** Opened from the e-mail link /verify-email?token=… — confirms the address once. */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const verify = useVerifyEmail();
  const { data: me } = useMe();
  const started = useRef(false);

  useEffect(() => {
    // Run exactly once, even under React StrictMode's double effects (the token is single-use).
    if (started.current || !token) return;
    started.current = true;
    verify.mutate(token);
  }, [token, verify]);

  const next = me ? <Link to="/">Open WatchTracker</Link> : <Link to="/login">Log in</Link>;

  return (
    <AuthCard title="Confirm e-mail" footer={next}>
      {!token && (
        <FormMessage kind="error">This link is incomplete. Open the link from the e-mail again.</FormMessage>
      )}
      {verify.isPending && <p aria-busy="true">Confirming…</p>}
      {verify.isSuccess && (
        <FormMessage kind="success">Your e-mail address is confirmed. You can now log in.</FormMessage>
      )}
      {verify.isError && (
        <>
          <FormMessage kind="error">{verify.error.message}</FormMessage>
          <p>
            You can ask for a new link from the <Link to="/login">log-in page</Link>.
          </p>
        </>
      )}
    </AuthCard>
  );
}
