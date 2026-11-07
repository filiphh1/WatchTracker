import { forgotPasswordSchema } from '@watchtracker/shared';
import { Link } from 'react-router';
import { useForgotPassword } from '../../api/auth';
import { Field, FormMessage } from '../../components/Field';
import { useForm } from '../../lib/useForm';
import { AuthCard } from './AuthCard';

/** Ask for a reset link. The answer is the same whether or not the address exists. */
export function ForgotPasswordPage() {
  const form = useForm(forgotPasswordSchema, { email: '' });
  const forgot = useForgotPassword();
  const submit = form.onSubmit(async ({ email }) => {
    await forgot.mutateAsync(email);
  });

  return (
    <AuthCard title="Forgot password" footer={<Link to="/login">Back to log in</Link>}>
      {forgot.isSuccess ? (
        <FormMessage kind="success">
          If an account uses {form.values.email}, a reset link is on its way. It is valid for 1 hour.
        </FormMessage>
      ) : (
        <form onSubmit={submit} noValidate>
          <p>Enter the e-mail address of your account and we’ll send you a link to choose a new password.</p>
          <Field
            label="E-mail"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            {...form.field('email')}
          />
          {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
          <button className="btn btn-primary" type="submit" disabled={forgot.isPending}>
            Send reset link
          </button>
        </form>
      )}
    </AuthCard>
  );
}
