// Profile → Notifications: turn push on for this device, choose what to be told about, test it.
import type { NotificationSettings } from '@watchtracker/shared';
import { Bell, BellOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePushSettings, useTestPush, useUpdatePushSettings } from '../api/notifications';
import { disablePush, enablePush, isSubscribed, pushSupport } from '../lib/push';
import { FormMessage } from './Field';
import { useToast } from './Toast';

const OPTIONS: { key: keyof NotificationSettings; label: string }[] = [
  { key: 'episodes', label: 'New episodes of my shows' },
  { key: 'releases', label: 'Releases of movies on my watch list' },
  { key: 'sequels', label: 'New sequels and prequels of my movies' },
  { key: 'weeklyDigest', label: 'Weekly e-mail with what is coming up' },
];

export function NotificationsSection() {
  const settings = usePushSettings();
  const update = useUpdatePushSettings();
  const test = useTestPush();
  const toast = useToast();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  useEffect(() => {
    void isSubscribed().then(setSubscribed);
  }, []);

  const toggleDevice = async () => {
    setBusy(true);
    try {
      if (subscribed) await disablePush();
      else await enablePush(); // runs inside the tap, as browsers require
      setSubscribed(!subscribed);
      void settings.refetch();
      toast({ message: subscribed ? 'Notifications turned off on this device' : 'Notifications turned on' });
    } catch (e) {
      toast({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (settings.isPending) return <p className="muted">Loading…</p>;
  if (settings.isError) return <FormMessage kind="error">{settings.error.message}</FormMessage>;
  const s = settings.data;

  return (
    <>
      {!s.pushAvailable ? (
        <FormMessage kind="info">Push notifications are not set up on this server.</FormMessage>
      ) : support === 'needs-home-screen' ? (
        <FormMessage kind="info">
          On iPhone and iPad, notifications work in the installed app: tap Share → <b>Add to Home Screen</b>,
          open WatchTracker from there (iOS 16.4 or newer) and come back here.
        </FormMessage>
      ) : support === 'unsupported' ? (
        <FormMessage kind="info">This browser does not support notifications.</FormMessage>
      ) : support === 'denied' ? (
        <FormMessage kind="info">
          Notifications are blocked for this site. Allow them in the browser or phone settings first.
        </FormMessage>
      ) : (
        <button
          className={subscribed ? 'btn' : 'btn btn-primary'}
          disabled={busy || subscribed === null}
          onClick={() => void toggleDevice()}
        >
          {subscribed ? <BellOff size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
          {subscribed ? 'Turn off notifications on this device' : 'Enable notifications on this device'}
        </button>
      )}
      <p className="muted small">
        {s.devices === 0
          ? 'No device receives notifications yet.'
          : s.devices === 1
            ? '1 device receives notifications.'
            : `${s.devices} devices receive notifications.`}
      </p>

      <fieldset className="checkboxes">
        <legend className="visually-hidden">What to be told about</legend>
        {OPTIONS.map((o) => (
          <label key={o.key} className="checkbox">
            <input
              type="checkbox"
              checked={s[o.key]}
              disabled={update.isPending}
              onChange={(e) =>
                update.mutate(
                  { [o.key]: e.target.checked },
                  { onError: (err) => toast({ message: err.message }) },
                )
              }
            />
            {o.label}
          </label>
        ))}
      </fieldset>

      {s.pushAvailable && s.devices > 0 && (
        <button
          className="btn"
          disabled={test.isPending}
          onClick={() =>
            test.mutate(undefined, {
              onSuccess: ({ delivered }) =>
                toast({
                  message:
                    delivered > 0 ? `Test sent to ${delivered} device(s)` : 'No device could be reached',
                }),
              onError: (e) => toast({ message: e.message }),
            })
          }
        >
          Send a test notification
        </button>
      )}
    </>
  );
}
