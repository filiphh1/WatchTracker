// Service worker: makes the app installable and receives push notifications while the app is closed.
// It does not cache pages: the server is the source of truth and the app needs a connection.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data;
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  // Only paths on this site are opened when the notification is tapped.
  const url =
    typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/';
  // A movie the notification offers to add: a button where the device supports it (not on iPhone, where tapping
  // opens the movie with an "Add to your Watch List?" prompt instead).
  const add =
    data.add && data.add.mediaType === 'movie' && Number.isInteger(data.add.tmdbId) ? data.add : undefined;
  event.waitUntil(
    self.registration.showNotification(data.title || 'WatchTracker', {
      body: data.body || '',
      tag: data.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url, add },
      actions: add ? [{ action: 'add', title: 'Add to Watch List' }] : [],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  if (event.action === 'add' && data.add) {
    // Adds the movie without opening the app (the login cookie goes along; 409 = already on a list).
    event.waitUntil(
      fetch('/api/tracking', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaType: 'movie', tmdbId: data.add.tmdbId }),
      }).then((res) =>
        self.registration.showNotification(
          res.ok || res.status === 409
            ? 'Added to your Watch List'
            : 'Could not add it — open the app to try again',
          { icon: '/icon-192.png', badge: '/icon-192.png', tag: 'add-result', data: { url: '/movies' } },
        ),
      ),
    );
    return;
  }
  const url = data.url || '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        return existing.navigate(url);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
