/* offline worker: the page is stored at install, so the very first visit is enough */
const CACHE = 'matba3a-gh-20261218-235946';
const SCOPE = self.registration.scope;
const PAGE = SCOPE;
const INDEX = SCOPE + 'index.html';
const ICONS = [SCOPE + 'icon-192.png', SCOPE + 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try { await c.addAll(ICONS); } catch (err) {}
    try {
      const r = await fetch(INDEX, { cache: 'no-store' });
      if (r && r.ok) { await c.put(INDEX, r.clone()); await c.put(PAGE, r.clone()); }
    } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url.split('#')[0];
  if (req.mode === 'navigate' || url === PAGE || url === INDEX) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req.url, { cache: 'no-store', credentials: 'same-origin' });
        if (res && res.ok) {
          const c = await caches.open(CACHE);
          try { await c.put(PAGE, res.clone()); await c.put(INDEX, res.clone()); } catch (err) {}
        }
        return res;
      } catch (err) {
        const c = await caches.open(CACHE);
        const hit = (await c.match(PAGE)) || (await c.match(INDEX));
        if (hit) return hit;
        return new Response('<!doctype html><meta charset=utf-8><h1>لا يوجد اتصال</h1>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }
  if (ICONS.indexOf(url) >= 0) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(url);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) { try { await c.put(url, res.clone()); } catch (err) {} }
      return res;
    })());
  }
});
