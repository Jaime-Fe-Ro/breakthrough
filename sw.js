/* Keeps a copy of the game so it opens with no connection.
   Online it always prefers the newest version, so nothing here needs bumping after a change. */
const CACHE = "breakthrough";
const FILES = ["./", "app.webmanifest", "icon.svg", "fonts/climate-crisis.woff2", "fonts/overpass.woff2", "icons/icon-192.png", "icons/icon-512.png", "icons/full-180.png"];

self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!saved) return fresh;
    fresh.catch(() => {});
    const slow = new Promise(done => setTimeout(done, 2500, saved));   // weak signal: stop waiting
    return Promise.race([fresh.then(r => r.ok ? r : saved, () => saved), slow]);
  })());
});
