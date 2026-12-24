/* Lets the game open with no connection. Each time it opens, the whole set of files is checked
   for changes and swapped in together, so old and new code never mix. Nothing here needs a
   version bump, but every new file must be added to FILES (tests/check.mjs checks). */
const CACHE = "breakthrough";
const PATIENCE = 2500;   // ms to wait for a weak signal before opening the saved copy
const FILES = [
  "./", "style.css", "app.webmanifest",
  "js/main.js", "js/config.js", "js/dev.js", "js/flight.js", "js/game.js", "js/input.js", "js/render.js", "js/settings.js",
  "js/shapes.js", "js/sound.js", "js/things.js", "js/ui.js", "js/util.js",
  "js/sections/index.js", "js/sections/road.js", "js/sections/walls.js", "js/sections/takeoff.js", "js/sections/comeup.js", "js/sections/next.js",
  "js/shaders/common.js", "js/shaders/tunnel.js", "js/shaders/block.js", "js/shaders/barrier.js", "js/shaders/glow.js", "js/shaders/ship.js", "js/shaders/tab.js", "js/shaders/post.js",
  "fonts/climate-crisis.woff2", "fonts/overpass.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/full-180.png",
];

const wait = ms => new Promise(done => setTimeout(done, ms));

async function download() {
  return Promise.all(FILES.map(async file => {
    const r = await fetch(file, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return [file, r];
  }));
}
async function save(files) {
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(([file, r]) => cache.put(file, r)));
  const current = new Set(FILES.map(file => new URL(file, self.registration.scope).href));   // drop files the game no longer has
  for (const request of await cache.keys()) if (!current.has(request.url)) await cache.delete(request);
}
/* Never let a full disk or a failed download stop the game from opening. */
async function trySave(files) { try { if (files) await save(files); } catch {} }
const saved = async request => (await caches.open(CACHE)).match(request, { ignoreSearch: true });

/* Checks for changes, but opens the saved copy if the signal is weak or anything goes wrong.
   A download that arrives late is saved once this visit has loaded, ready for the next one. */
async function openPage(e) {
  const files = download().catch(() => null);
  const inTime = await Promise.race([files.then(() => true), wait(PATIENCE).then(() => false)]);
  if (inTime) await trySave(await files);
  else e.waitUntil(files.then(async late => { await wait(5000); await trySave(late); }));
  return (await saved("./")) || fetch(e.request);
}

self.addEventListener("install", e => e.waitUntil(download().then(save).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const { method, mode, url } = e.request, home = self.registration.scope;
  if (method !== "GET" || !url.startsWith(home)) return;
  const isGame = mode === "navigate" && [home, home + "index.html"].includes(url.split(/[?#]/)[0]);
  e.respondWith(isGame ? openPage(e) : saved(e.request).then(r => r || fetch(e.request)));
});
