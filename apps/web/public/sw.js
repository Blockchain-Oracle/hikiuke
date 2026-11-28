/*
 * Hikiuke's service worker: alerts only. A push shows one notification per tag (a later one with
 * the same tag replaces it, which is how "Handled on your phone" replaces a decision). Tapping
 * opens the exact decision in an open Hikiuke tab, or a new one.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let alert;
  try {
    alert = event.data.json();
  } catch {
    return;
  }
  event.waitUntil(
    self.registration.showNotification(alert.title, {
      body: alert.body,
      tag: alert.tag,
      renotify: !alert.silent,
      silent: Boolean(alert.silent),
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { url: alert.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? '/needs-you', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          await client.focus();
          return client.navigate(target);
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
