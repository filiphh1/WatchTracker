import { changeEmailSchema, changePasswordSchema, changeUsernameSchema } from '@watchtracker/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useLogout, useMe, useUpdateAccount } from '../api/auth';
import { useAvatar } from '../api/media';
import { Field, FormMessage } from '../components/Field';
import { ImagePicker } from '../components/ImagePicker';
import { ImportExportSection } from '../components/ImportExportSection';
import { NotificationsSection } from '../components/NotificationsSection';
import { UniversesSection } from '../components/UniversesSection';
import { useToast } from '../components/Toast';
import { useForm } from '../lib/useForm';

/** Upload or remove the profile picture. */
function AvatarForm({ hasAvatar }: { hasAvatar: boolean }) {
  const { upload, remove } = useAvatar();
  const toast = useToast();
  const onError = (e: Error) => toast({ message: e.message });
  return (
    <>
      <p className="muted small">
        JPEG, PNG or WebP, up to 5 MB. It is cropped to a square and only you can see it.
      </p>
      <ImagePicker
        label={hasAvatar ? 'Choose a new picture' : 'Upload a picture'}
        busy={upload.isPending}
        onPick={(file) =>
          upload.mutate(file, { onError, onSuccess: () => toast({ message: 'Profile picture updated' }) })
        }
      />
      {hasAvatar && (
        <button
          className="link-danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(undefined, { onError })}
        >
          Remove picture
        </button>
      )}
    </>
  );
}

function UsernameForm({ current }: { current: string }) {
  const form = useForm(changeUsernameSchema, { username: current, currentPassword: '' });
  const update = useUpdateAccount<{ username: string; currentPassword: string }>('username');
  const submit = form.onSubmit(async (data) => {
    await update.mutateAsync(data);
    form.setValues((v) => ({ ...v, currentPassword: '' }));
  });
  return (
    <form onSubmit={submit} noValidate>
      <Field label="New username" autoCapitalize="none" {...form.field('username')} />
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        {...form.field('currentPassword')}
      />
      {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
      {update.isSuccess && <FormMessage kind="success">Username changed.</FormMessage>}
      <button className="btn btn-primary" disabled={update.isPending}>
        Change username
      </button>
    </form>
  );
}

function EmailForm({ current }: { current: string }) {
  const form = useForm(changeEmailSchema, { email: current, currentPassword: '' });
  const update = useUpdateAccount<{ email: string; currentPassword: string }>('email');
  const submit = form.onSubmit(async (data) => {
    await update.mutateAsync(data);
    form.setValues((v) => ({ ...v, currentPassword: '' }));
  });
  return (
    <form onSubmit={submit} noValidate>
      <Field label="New e-mail" type="email" autoCapitalize="none" {...form.field('email')} />
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        {...form.field('currentPassword')}
      />
      {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
      {update.isSuccess && (
        <FormMessage kind="success">
          E-mail changed. Confirm the new address with the link we sent to it.
        </FormMessage>
      )}
      <button className="btn btn-primary" disabled={update.isPending}>
        Change e-mail
      </button>
    </form>
  );
}

function PasswordForm() {
  const form = useForm(changePasswordSchema, { currentPassword: '', newPassword: '' });
  const update = useUpdateAccount<{ currentPassword: string; newPassword: string }>('password');
  const submit = form.onSubmit(async (data) => {
    await update.mutateAsync(data);
    form.setValues({ currentPassword: '', newPassword: '' });
  });
  return (
    <form onSubmit={submit} noValidate>
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        {...form.field('currentPassword')}
      />
      <Field
        label="New password"
        type="password"
        autoComplete="new-password"
        {...form.field('newPassword')}
      />
      {form.formError && <FormMessage kind="error">{form.formError}</FormMessage>}
      {update.isSuccess && (
        <FormMessage kind="success">Password changed. Your other devices have been logged out.</FormMessage>
      )}
      <button className="btn btn-primary" disabled={update.isPending}>
        Change password
      </button>
    </form>
  );
}

/** Profile: account details and settings in collapsible sections. */
export function ProfilePage() {
  const { data: user } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();
  const [open, setOpen] = useState<string | null>(null);
  if (!user) return null;

  const section = (id: string, title: string, body: React.ReactNode) => (
    <details className="card" open={open === id} onToggle={(e) => e.currentTarget.open && setOpen(id)}>
      <summary>{title}</summary>
      <div className="card-body">{body}</div>
    </details>
  );

  return (
    <div className="page">
      <div className="card profile-head">
        <div className="avatar">
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="Your profile picture" />
          ) : (
            <span aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div>
          <p className="profile-name">{user.username}</p>
          <p className="muted">
            {user.email} {user.emailVerified ? '· verified' : '· not verified'}
          </p>
        </div>
      </div>

      {section('avatar', 'Profile picture', <AvatarForm hasAvatar={!!user.avatarUrl} />)}
      {section('username', 'Change username', <UsernameForm current={user.username} />)}
      {section('email', 'Change e-mail', <EmailForm current={user.email} />)}
      {section('password', 'Change password', <PasswordForm />)}
      {section('notifications', 'Notifications', <NotificationsSection />)}
      {section('universes', 'Universes', <UniversesSection />)}
      {section('import-export', 'Import / Export', <ImportExportSection />)}

      <button
        className="btn btn-danger"
        disabled={logout.isPending}
        onClick={() => logout.mutate(undefined, { onSettled: () => navigate('/login', { replace: true }) })}
      >
        Log out
      </button>

      {/* TMDB attribution (required by TMDB's terms): their logo, unchanged, and the notice. */}
      <footer className="tmdb-attribution">
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
          <img src="/tmdb-logo.svg" alt="The Movie Database (TMDB)" width={120} height={16} />
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </footer>
    </div>
  );
}
