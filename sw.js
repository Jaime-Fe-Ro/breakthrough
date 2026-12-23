/* Lets the game open with no connection. Each time it opens, the whole set of files is checked
   for changes and swapped in together, so old and new code never mix. Nothing here needs a
   version bump, but every new file must be added to FILES (tests/check.mjs checks). */
const CACHE = "breakthrough";
const PATIENCE = 2500;   // ms to wait for a weak signal before opening the saved copy
const FILES = [
  "./", "style.css", "app.webmanifest", "icon.svg",
  "js/main.js", "js/config.js", "js/dev.js", "js/game.js", "js/input.js", "js/render.js", "js/settings.js",
  "js/shapes.js", "js/sound.js", "js/ui.js", "js/util.js", "js/shaders/scene.js", "js/shaders/post.js",
  "fonts/climate-crisis.woff2", "fonts/overpass.woff2",
  "icons/icon-192.png", "icons/icon-512.png", "icons/full-180.png",
];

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
}
const wait = ms => new Promise(done => setTimeout(done, ms));

async function openPage(e) {
  const update = download();
  const inTime = await Promise.race([update.then(() => true, () => false), wait(PATIENCE).then(() => false)]);
  if (inTime) await save(await update);
  else e.waitUntil(update.then(async files => { await wait(5000); await save(files); }, () => {}));   // for next time
  return (await caches.match("./")) || fetch(e.request);
}

self.addEventListener("install", e => e.waitUntil(download().then(save).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  const isGame = e.request.mode === "navigate" && [self.registration.scope, self.registration.scope + "index.html"].includes(e.request.url.split(/[?#]/)[0]);
  e.respondWith(isGame ? openPage(e) : caches.match(e.request, { ignoreSearch: true }).then(saved => saved || fetch(e.request)));
});
