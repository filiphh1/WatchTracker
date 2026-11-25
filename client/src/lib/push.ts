// Turning Web Push on for this device. Browser rules that shape this code:
//   * Permission may only be asked from a user's tap (enablePush is called from a click handler).
//   * iPhone/iPad: only for apps added to the Home Screen, iOS 16.4 or newer, over trusted HTTPS.
//   * A service worker must be registered; it receives the pushes while the app is closed.
import { api, get, post } from '../api/client';

export type PushSupport = 'available' | 'unsupported' | 'needs-home-screen' | 'denied';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!hasApis) return isIos() && !isStandalone() ? 'needs-home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'available';
}

/** VAPID public key (base64url) → the byte array PushManager.subscribe expects. */
export function base64UrlToBytes(value: string): Uint8Array {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration> {
  // In production main.tsx registers it already; registering again is harmless and needed in development.
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

/** Must be called from a click/tap handler. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted')
    throw new Error(
      'Notifications were not allowed. You can change this in the settings of your browser or phone.',
    );
  const { publicKey } = await get<{ publicKey: string }>('/api/push/vapid-public-key');
  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey) as BufferSource,
    }));
  await post('/api/push/subscriptions', subscription.toJSON());
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  await api('DELETE', '/api/push/subscriptions', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

/** Whether this browser currently holds a push subscription. */
export async function isSubscribed(): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}
