import { PASSWORD_MIN, registerSchema } from '@watchtracker/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { useRegister, useResendVerification } from '../../api/auth';
import { Field, FormMessage } from '../../components/Field';
import { useForm } from '../../lib/useForm';
import { AuthCard } from './AuthCard';

/** Create an account; the server e-mails a confirmation link. */
export function RegisterPage() {
  const form = useForm(registerSchema, { username: '', email: '', password: '' });
  const register = useRegister();
  const resend = useResendVerification();
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = form.onSubmit(async (data) => {
    await register.mutateAsync(data);
    setSentTo(data.email);
  });

  if (sentTo)
    return (
      <AuthCard title="Check your inbox" footer={<Link to="/login">Back to log in</Link>}>
        <p>
          We sent a confirmation link to <strong>{sentTo}</strong>. Open it to activate your account (it is
          valid for 48 hours).
        </p>
        {resend.isSuccess ? (
          <FormMessage kind="success">Sent again.</FormMessage>
        ) : (
          <button
            className="btn btn-secondary"
            disabled={resend.isPending}
            onClick={() => resend.mutate(sentTo)}
          >
            Didn’t get it? Send again
          </button>
        )}
      </AuthCard>
    );

  return (
    <AuthCard
      title="Create an account"
      footer={
        <span>
          Already have one? <Link to="/login">Log in</Link>
        </span>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          hint="3–30 letters, digits, dot, dash or underscore"
          {...form.field('username')}
        />
        <Field
          label="E-mail"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          {...form.field('email')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters`}
          {...form.field('password')}
        />
        {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
        <button className="btn btn-primary" type="submit" disabled={register.isPending}>
          {register.isPending ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </AuthCard>
  );
}
