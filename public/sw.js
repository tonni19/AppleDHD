/*
 * Keeps the web app openable without a connection. It never sees the planner:
 * that lives in the browser's own storage, not in any request.
 *
 *   the page        newest from the network, last known copy when there is none
 *   /_next/static   named after its own contents, so a cached copy is always right
 *   pictures etc.   cached copy now, quietly replaced for next time
 */
const CACHE = 'appledhd-1';
const ART = ['logo', 'calendar', 'today', 'upcoming', 'goals', 'cycle', 'budget', 'notes', 'settings', 'search'].map(n => `/${n}.png`);
const STICKERS = ['flame', 'flame-low', 'flame-out', 'moon', 'apples', 'bell', 'taka', 'rupee', 'dollar', 'euro', 'pound', 'yen', 'naira', 'rs'];
const SMALL = [...ART.map(p => p.slice(1, -4)), ...STICKERS].flatMap(n => [`/small/${n}-64.webp`, `/small/${n}-128.webp`]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('/', { cache: 'no-cache' });
    if (!page.ok) return;
    const html = await page.clone().text();
    await cache.put('/', page);
    const built = new Set(html.match(/\/_next\/static\/[^"'\\)\s]+/g) ?? []);
    // One missing picture must not stop the rest from being kept.
    await Promise.allSettled([...built, ...ART, ...STICKERS.map(n => `/stickers/${n}.png`), ...SMALL, '/artwork/cafe.png', '/small/cafe-280.webp', '/small/cafe-540.webp', '/manifest.webmanifest'].map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        if (fresh.ok && url.pathname === '/') await cache.put('/', fresh.clone());
        return fresh;
      } catch {
        return (await cache.match('/')) ?? Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(request);
    if (kept && url.pathname.startsWith('/_next/static/')) return kept;
    const fresh = fetch(request).then(res => {
      if (res.ok) void cache.put(request, res.clone());
      return res;
    });
    if (!kept) return fresh;
    event.waitUntil(fresh.catch(() => undefined));
    return kept;
  })());
});
