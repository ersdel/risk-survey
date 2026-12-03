// Retire existing installations of the removed location-sharing page.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete('sos-v1').finally(() => self.registration.unregister()));
});
