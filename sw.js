/* Meeting Memo Service Worker */
const VERSION = 'v6';
const SHELL = `mm-shell-${VERSION}`;
const CDN = 'mm-cdn-v1';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192-white.png', './icon-512-white.png', './apple-touch-icon-white.png'];
const CDN_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await Promise.all(ASSETS.map(async a => { try { await c.add(a); } catch (err) { console.warn('precache miss', a, err); } }));
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== SHELL && k !== CDN).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // app shell: network-first so updates land quickly, cache fallback for offline
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) { const c = await caches.open(SHELL); c.put(req, res.clone()); }
        return res;
      } catch {
        const cached = await caches.match(req, { ignoreSearch: true });
        return cached || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
      }
    })());
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) {
    // SDK from CDN: cache-first, stale-while-revalidate
    e.respondWith((async () => {
      const c = await caches.open(CDN);
      const cached = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
      return cached || (await net) || Response.error();
    })());
  }
});
