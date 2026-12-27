/* HEMC service worker — network-first: selalu ambil versi terbaru; cache hanya dipakai saat offline. */
const CACHE = 'hemc-20261227';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  // Supabase, Apps Script, dan CDN tidak disentuh
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // no-cache = selalu tanya server dulu (hemat: 304 bila tidak berubah)
      const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
      if (res.redirected && req.mode === 'navigate') return Response.redirect(res.url);
      if (res.status === 200) event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      throw err;
    }
  })());
});

self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'HEMC', {
    body: d.body || '', tag: d.tag || undefined, icon: 'icon-192.png', badge: 'icon-192.png',
    vibrate: [200, 100, 200], data: { view: d.view || '' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const view = (event.notification.data && event.notification.data.view) || '';
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    if (win) {
      await win.focus();
      win.postMessage({ type: 'notif-click', view });
    } else {
      await self.clients.openWindow(view ? './?notif=' + encodeURIComponent(view) : './');
    }
  })());
});
