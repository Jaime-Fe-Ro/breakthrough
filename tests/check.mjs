/* Opens the game in headless Chrome and checks that it still works. No packages needed.

     node tests/check.mjs           checks only
     node tests/check.mjs --shots   also saves pictures of each stage to tests/shots/

   Set CHROME to the browser's path if it is somewhere unusual. */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const chromePath = [
  process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
].find(p => p && existsSync(p));
if (!chromePath) throw new Error("Chrome not found. Set CHROME to its path.");

const sleep = ms => new Promise(done => setTimeout(done, ms));
const problems = [];
const check = (ok, text) => { console.log(ok ? "ok  " : "FAIL", text); if (!ok) problems.push(text); };

/* ---------- Server and browser ---------- */
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const path = join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!existsSync(path)) { res.writeHead(404).end(); return; }
  /* The same caching headers as GitHub Pages. */
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "text/plain", "cache-control": "max-age=600", vary: "Accept-Encoding" }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;

/* A short path on purpose: in a long one, Chrome on Windows cannot overwrite offline files. */
const profile = mkdtempSync(join(tmpdir(), "breakthrough-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const portFile = join(profile, "DevToolsActivePort");
for (let i = 0; i < 60 && !existsSync(portFile); i++) await sleep(250);
await sleep(250);
const [port] = readFileSync(portFile, "utf8").split("\n");
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page");
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(done => { socket.onopen = done; });
const waiting = new Map();
let lastId = 0;
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { waiting.get(m.id)(m.result ?? m); waiting.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") check(false, "page error: " + m.params.exceptionDetails.exception?.description);
};
const send = (method, params = {}) => new Promise(done => { waiting.set(++lastId, done); socket.send(JSON.stringify({ id: lastId, method, params })); });
async function run(code) {   // runs inside the page, with the game's modules at hand
  const expression = `(async () => {
    const { G, step, startRun, jump, thumbFor } = await import("${url}js/game.js"), { dev } = await import("${url}js/settings.js"), { corners, draw } = await import("${url}js/render.js"), { BREAK, DEMO, FOLD, LULLS, atMinute, cubeAt, outAt, reachAt, riseAt, speedAt } = await import("${url}js/config.js"), { direction, isClear } = await import("${url}js/shapes.js"), { EFFECTS, effectsAt, makePlan } = await import("${url}js/trip.js");
    ${code} })()`;
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) check(false, "script error: " + r.exceptionDetails.exception?.description);
  return r.result?.value;
}
async function finish() {
  if (server.listening) { server.closeAllConnections(); server.close(); }
  const closed = new Promise(done => chrome.once("exit", done));
  await send("Browser.close"); await closed;
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
}

/* ---------- Checks ---------- */
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url }); await sleep(2500);
check(await run(`return G.mode === "home" && G.dist > DEMO[0]`), "opens, with the demo flying behind the menu");

const press = async (x, y) => { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(400); };
const settingsAt = await run(`const r = document.getElementById("openSettings").getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2];`);
await press(...settingsAt);
const opened = await run(`const open = !document.getElementById("options").hidden && G.mode === "home"; document.getElementById("closeSettings").click(); return open;`);
await press(30, 400);
check(opened && await run(`return G.mode === "play"`), "a tap anywhere starts a run, except on Settings");

const flown = await run(`
  dev.auto = true;
  const depths = [];
  for (let i = 0; i < 8; i++) { startRun(0); while (G.dist < BREAK[1] + 3000 && G.mode === "play") step(.0125); depths.push(Math.floor(G.dist - BREAK[1]) + " m with " + G.lives + " lives"); }
  dev.auto = false;
  return depths;`);
const unhurt = flown.every(d => d === "3000 m with 3 lives");
check(unhurt, "autopilot clears 8 runs to 3000 m into hyperspace unhurt, so barriers are passable" + (unhurt ? "" : ": " + flown.join(", ")));

const road = await run(`
  let time = 0; for (let d = 0; d < BREAK[0]; d++) time += 1/speedAt(d);
  return { time, start: riseAt(200), peaks: [2.2, 4.4, 6.2, 8.2, 10.2, 12].map(m => riseAt(atMinute(m))), lulls: LULLS.map(riseAt) };`);
const rising = list => list.every((x, i) => !i || x > list[i - 1]);
check(Math.abs(road.time - 720) < 15, `the breakthrough comes after twelve minutes (${Math.round(road.time)} s)`);
check(road.start === 0 && rising(road.peaks) && rising(road.lulls) && road.lulls.every((x, i) => x < road.peaks[i]), "the come-up starts bare and rises in waves");
check(await run(`const seen = new Set();
  for (let i = 0; i < 30; i++) { const out = effectsAt(atMinute(2.2), makePlan(), []); seen.add(EFFECTS[out.indexOf(Math.max(...out))]); }
  return seen.size;`) > 4, "runs start with different wall effects");
check(await run(`startRun(BREAK[1]);
  const [b] = G.barriers; let same = 0;
  for (let i = 0; i < 2000; i++) { const x = Math.random() - .5, y = Math.random() - .5, a = Math.random()*6.3; same += isClear(b, x, y, direction(0, 0, 1), 0) === isClear(b, x, y, direction(Math.cos(a), Math.sin(a), 1), 0); }
  return same;`) === 0, "a full turn through the 4th dimension inverts a barrier");

check(await run(`const at = m => outAt(atMinute(m));
  return !cubeAt(atMinute(3)) && at(4.5) === -1 && Math.abs(at(5.5)) < .1 && Math.abs(at(6.5)) < .1 && at(12) === 1 && FOLD >= atMinute(6.5) && !reachAt(atMinute(6));`),
  "the ship is flat for three minutes, its cubes are level halfway, and the second is outside at the breakthrough");
const pose = await run(`dev.clear = true; startRun(BREAK[1]);
  const settle = (u, v, n = 400) => { G.tu = u; G.tv = v; for (let i = 0; i < n; i++) { step(.0125); draw(); } return [...corners]; };
  const apart = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
  const size = a => Math.max(...a.map(Math.abs)), rest = settle(0, 0, 1600), still = settle(0, 0), right = settle(.5, 0), up = settle(0, .5), over = settle(1, 0);
  dev.clear = false;
  return { still: apart(rest, still), right: apart(rest, right), up: apart(right, up), before: [size(rest.slice(0, 16)), size(rest.slice(16))], after: [size(over.slice(0, 16)), size(over.slice(16))] };`);
check(pose.still < .002 && pose.right > .03 && pose.up > .03, "in hyperspace the ship only turns with the left thumb");
check(pose.before[1] > pose.before[0]*1.3 && pose.after[0] > pose.after[1]*1.3, "a full turn swaps its inner and outer cubes");

const idle = await run(`startRun(0); for (let i = 0; i < 40000 && G.mode !== "over"; i++) step(.0125); return document.getElementById("overDepth").textContent;`);
check(idle > 0 && idle < 200, `a player who never moves is out early (${idle} m)`);

const touch = (type, ...points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
await run(`startRun(BREAK[1]);`);
const drag = async x => { await touch("touchStart", [x, 600]); await touch("touchMove", [x + 30, 600]); await touch("touchMove", [x + 60, 600]); await touch("touchEnd"); };
await drag(280);
check(await run(`return Math.hypot(G.tx, G.ty) > .2 && !G.tu && !G.tv`), "the right thumb only steers");
await run(`G.tx = G.ty = 0;`); await drag(60);
check(await run(`return Math.hypot(G.tu, G.tv) > .2 && !G.tx && !G.ty`), "the left thumb only turns");

check(await run(`const el = id => document.getElementById(id), seen = id => el(id).getClientRects().length > 0, both = () => seen("devBtn") + seen("dev");
  startRun(0); const off = both(); el("devOn").click(); const on = both();
  el("devAuto").click(); el("devHide").click(); const hidden = both(), kept = dev.auto;
  el("pause").click(); el("devShow").click(); el("resume").click(); const back = both();
  el("devOn").click();
  return [off, on, hidden, back].join() === "0,2,0,2" && kept && !dev.auto;`), "the dev tools can be hidden mid-run and brought back from the pause menu");

const sw = readFileSync(join(root, "sw.js"), "utf8");
const missing = ["js", "js/shaders", "fonts"].flatMap(d => readdirSync(join(root, d)).filter(f => /\.(js|woff2)$/.test(f)).map(f => `${d}/${f}`)).filter(f => !sw.includes(`"${f}"`));
check(!missing.length, "sw.js lists every file" + (missing.length ? ": add " + missing.join(", ") : ""));

if (process.argv.includes("--shots")) {
  const out = join(root, "tests", "shots");
  mkdirSync(out, { recursive: true });
  const stages = await run(`return [...[.1, 1.5, 2.2, 3.4, 4.2, 4.7, 5.1, 5.6, 6, 6.6, 7.4, 8.2, 9.4, 10.2, 11, 11.8].map(atMinute), ...[-150, 30, 400, 1100, 2500].map(d => BREAK[1] + d)]`);
  for (const depth of stages) {
    await run(`dev.auto = true; startRun(0); jump(${depth}); for (let i = 0; i < 160; i++) step(.0125); dev.auto = false; dev.speed = 0;`);
    await sleep(350);
    writeFileSync(join(out, String(depth).padStart(5, "0") + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    await run(`dev.speed = 1;`);
  }
  for (const name of await run(`return EFFECTS`)) for (const depth of await run(`return [2.2, 4.4, 8.2].map(atMinute)`)) {   // each wall effect on its own
    await run(`dev.effect = "${name}"; dev.clear = true; startRun(0); jump(${depth}); for (let i = 0; i < 40; i++) { step(.0125); draw(); } dev.speed = 0;`);
    await sleep(150);
    writeFileSync(join(out, `wall-${name}-${depth}.png`), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    await run(`Object.assign(dev, { effect: "", clear: false, speed: 1 });`);
  }
  for (let i = 0; i < 5; i++) for (const amount of [0, .33, .66, 1, "best"]) {   // one barrier, turned from rest to inverted, then the way it wants
    await run(`${amount === 0 ? "startRun(BREAK[1] - 900); jump(BREAK[1] + 300); for (let i = 0; i < 400 && G.barriers[0].z - G.dist > 7; i++) step(.0125); dev.speed = 0; G.turned = 9;" : ""}
      const [u, v] = ${amount === "best" ? "thumbFor(G.barriers[0])" : `[${amount}*Math.cos(${i}), ${amount}*Math.sin(${i})]`};
      G.tu = u; G.tv = v; for (let i = 0; i < 40; i++) { step(.0125); draw(); }`);
    await sleep(150);
    writeFileSync(join(out, `turn-${i}-${amount}.png`), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    if (amount === "best") await run(`dev.speed = 1;`);
  }
  console.log("     pictures are in tests/shots/");
}

await run(`return navigator.serviceWorker.ready.then(() => 1)`);
const opens = () => run(`return G.mode === "home" && G.dist > DEMO[0] && !!navigator.serviceWorker.controller`);
for (const visit of ["second", "third"]) { await send("Page.navigate", { url }); await sleep(2500); check(await opens(), `opens a ${visit} time, online`); }
server.closeAllConnections(); await new Promise(done => server.close(done));
await send("Page.reload"); await sleep(2500);
check(await opens(), "opens again with the server gone");

await finish();
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nAll good");
process.exit(problems.length ? 1 : 0);
