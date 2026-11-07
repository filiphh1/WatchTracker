// Service worker. Required for "Add to Home Screen" as an app and, later, for push notifications.
// It does not cache anything yet: the app always talks to the server (the server is the source of truth).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
