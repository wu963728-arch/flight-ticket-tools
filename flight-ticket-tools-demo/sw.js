'use strict';
// Notification handling only. Price requests and HTML are never cached here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) {
      existing.postMessage({ type: 'OPEN_TRACKING' });
      await existing.focus();
    } else {
      await self.clients.openWindow('/?view=tracking');
    }
  })());
});
