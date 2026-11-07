import { PASSWORD_MIN, passwordSchema } from '@watchtracker/shared';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useResetPassword } from '../../api/auth';
import { Field, FormMessage } from '../../components/Field';
import { useForm } from '../../lib/useForm';
import { AuthCard } from './AuthCard';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'The passwords do not match', path: ['confirm'] });

/** Opened from the e-mail link /reset-password?token=… */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const form = useForm(schema, { password: '', confirm: '' });
  const reset = useResetPassword();
  const submit = form.onSubmit(async ({ password }) => {
    await reset.mutateAsync({ token, password });
  });

  if (reset.isSuccess)
    return (
      <AuthCard title="Password changed" footer={<Link to="/login">Log in</Link>}>
        <FormMessage kind="success">
          Your password has been changed. For safety, every device has been logged out.
        </FormMessage>
      </AuthCard>
    );

  return (
    <AuthCard title="Choose a new password" footer={<Link to="/forgot-password">Request a new link</Link>}>
      {!token ? (
        <FormMessage kind="error">This link is incomplete. Open the link from the e-mail again.</FormMessage>
      ) : (
        <form onSubmit={submit} noValidate>
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            hint={`At least ${PASSWORD_MIN} characters`}
            {...form.field('password')}
          />
          <Field
            label="Repeat new password"
            type="password"
            autoComplete="new-password"
            {...form.field('confirm')}
          />
          {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
          <button className="btn btn-primary" type="submit" disabled={reset.isPending}>
            Change password
          </button>
        </form>
      )}
    </AuthCard>
  );
}
