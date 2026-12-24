// Bu adreste daha önce BİLSEM Studio vardı. Cihazlarda kalan çevrimdışı kopyasını temizler, sonra kendini kaldırır.
const prefix = 'bilsem:' + self.registration.scope + ':';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(prefix)) await caches.delete(name);
  await self.clients.claim();
  const pages = await self.clients.matchAll({type: 'window'});
  await self.registration.unregister();
  for (const page of pages) if (!page.url.includes('/mercan-arena/')) page.navigate(self.registration.scope).catch(() => {});
})()));
