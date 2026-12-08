import { loginSchema } from '@watchtracker/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { useLogin, useResendVerification } from '../../api/auth';
import { ApiRequestError } from '../../api/client';
import { Field, FormMessage } from '../../components/Field';
import { useForm } from '../../lib/useForm';
import { AuthCard } from './AuthCard';

/** Log in with username or e-mail. Offers a new verification link if the address is not verified. */
export function LoginPage() {
  const form = useForm(loginSchema, { login: '', password: '' });
  const login = useLogin();
  const resend = useResendVerification();
  const [unverified, setUnverified] = useState(false);

  // On success the cached user is set, and <GuestOnly> redirects to the "?next=" page.
  const submit = form.onSubmit(async (data) => {
    setUnverified(false);
    resend.reset();
    try {
      await login.mutateAsync(data);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'EMAIL_NOT_VERIFIED') setUnverified(true);
      throw err;
    }
  });

  return (
    <AuthCard
      title="Log in"
      footer={
        <>
          <Link to="/forgot-password">Forgot your password?</Link>
          <span>
            New here? <Link to="/register">Create an account</Link>
          </span>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="Username or e-mail"
          autoComplete="username"
          autoCapitalize="none"
          {...form.field('login')}
        />
        <Field label="Password" type="password" autoComplete="current-password" {...form.field('password')} />
        {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
        {unverified &&
          (resend.isSuccess ? (
            <FormMessage kind="success">A new confirmation link is on its way. Check your inbox.</FormMessage>
          ) : (
            <>
              {resend.isError && <FormMessage kind="error">{resend.error.message}</FormMessage>}
              <button
                type="button"
                className="btn btn-secondary"
                disabled={resend.isPending}
                onClick={() => resend.mutate(form.values.login)}
              >
                {resend.isPending ? 'Sending…' : 'Send the confirmation e-mail again'}
              </button>
            </>
          ))}
        <button className="btn btn-primary" type="submit" disabled={login.isPending}>
          {login.isPending ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}
