/* Opens the game in headless Chrome and checks that it still works. No packages needed.

     node tests/check.mjs           checks only
     node tests/check.mjs --shots   also saves pictures of each dimension to tests/shots/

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
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  const path = join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!existsSync(path)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "text/plain", "cache-control": "max-age=600" }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;

/* A short path on purpose: in a long one, Chrome on Windows cannot overwrite offline files. */
const profile = mkdtempSync(join(tmpdir(), "bt-"));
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
    const [game, levels, world] = await Promise.all(["game", "levels", "world"].map(f => import("${url}js/" + f + ".js")));
    const { G, start, step, blink, steer } = game, { DIMS } = levels, { mod, shipCells } = world;
    const el = id => document.getElementById(id), tick = 1/120;
    const seeded = n => () => (n = (n*16807) % 2147483647)/2147483647;
    ${code} })()`;
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) check(false, "script error: " + r.exceptionDetails.exception?.description);
  return r.result?.value;
}

/* ---------- Checks ---------- */
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true });
await send("Page.navigate", { url }); await sleep(1500);
check(await run(`return G.mode === "home" && !el("home").hidden`), "opens on the title screen");

const touch = (type, ...points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
await touch("touchStart", [40, 420]); await touch("touchEnd"); await sleep(300);
check(await run(`return G.mode === "play" && G.dim === 1 && G.phase === "morph"`), "a tap on the title screen grows the dot into a line");

/* Every course can be finished without being hit: the autopilot moves no faster than a thumb. */
const runs = await run(`const list = [];
  for (let i = 1; i <= 40; i++) {
    start(1, { rand: seeded(i*977) }); G.auto = true; let lost = 0, lives = 3; const times = [0, 0, 0, 0, 0];
    while (G.mode === "play" && G.time < 900) { const d = G.dim, l = G.lives; step(tick); if (G.lives < l && G.dim === d) lost++; times[G.dim] += tick; }
    list.push({ won: G.mode === "won", lost, time: G.time, times });
  }
  return list;`);
check(runs.every(r => r.won && !r.lost), `autopilot finishes ${runs.length} whole runs unhurt, so there is always a way through (${runs.filter(r => !r.won).length} unfinished, ${runs.reduce((s, r) => s + r.lost, 0)} hits)`);
const mean = d => Math.round(runs.reduce((s, r) => s + r.times[d], 0)/runs.length);
check(runs.every(r => r.time > 150 && r.time < 330), `a clean run is 3 to 5 minutes (about ${mean(1)} s line, ${mean(2)} s plane, ${mean(3)} s tunnel, ${mean(4)} s tesseract)`);

const idle = await run(`const list = []; for (let d = 1; d <= 4; d++) { start(d, { rand: seeded(d*31) }); while (G.mode === "play" && G.time < 120) step(tick); list.push([G.mode, Math.round(G.time)]); } return list;`);
check(idle.every(([mode, t]) => mode === "over" && t < 40), `doing nothing ends the run in every dimension (${idle.map(i => i[1]).join(", ")} s)`);

/* Each move belongs to its dimension and the ones after. */
const moves = await run(`const out = [];
  for (let d = 1; d <= 4; d++) { start(d); G.phase = "run"; G.path = { beat: 1e9 }; const u = G.tu; steer(1); const moved = G.tu !== u; const v = G.u; game.flip(); game.slice(); out.push([moved, G.u !== v, G.w === 1, blink(), blink()]); }
  return out;`);
check(JSON.stringify(moves) === JSON.stringify([[false,false,false,true,false],[true,false,false,true,false],[true,true,false,true,false],[true,true,true,true,false]]),
  "moving comes with the plane, flipping with the tunnel and slicing with the tesseract; blinking cannot be spammed");

/* Real touches */
const hold = d => run(`start(${d}); G.phase = "run"; G.phaseTime = 0; G.path = { beat: 1e9 }; G.things = []; return 1;`);
await hold(1); await touch("touchStart", [200, 600]);
check(await run(`return G.blink > 0`), "on the line, a touch blinks at once"); await touch("touchEnd");
await hold(2); await touch("touchStart", [200, 600]); await touch("touchMove", [230, 600]); await touch("touchMove", [270, 600]); await touch("touchEnd");
check(await run(`return G.tu > 2.6 && G.blink === 0`), "a drag moves and does not blink");
await hold(2); await touch("touchStart", [200, 600]); await touch("touchEnd");
check(await run(`return G.blink > 0`), "a tap blinks");
await hold(3); await touch("touchStart", [200, 600]); await touch("touchMove", [202, 570]); await touch("touchMove", [203, 520]); await touch("touchEnd");
check(await run(`return Math.abs(G.u - 10) < .3 && G.blink === 0`), "a swipe up flips to the ceiling");
await hold(4); await touch("touchStart", [120, 600]); await touch("touchStart", [120, 600], [300, 600]); await touch("touchEnd");
check(await run(`return G.w === 1`), "a second finger steps to the other slice");

await run(`game.quit(); return 1;`);
check(await run(`return !el("home").hidden && el("pause").hidden`), "ending a run goes back to the title screen");

const sw = readFileSync(join(root, "sw.js"), "utf8");
const missing = ["js", "icons"].flatMap(d => readdirSync(join(root, d)).map(f => `${d}/${f}`)).filter(f => !sw.includes(`"${f}"`));
check(!missing.length, "sw.js lists every file" + (missing.length ? ": add " + missing.join(", ") : ""));

if (process.argv.includes("--shots")) {
  const out = join(root, "tests", "shots");
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith(".png")) rmSync(join(out, f));
  const shoot = async name => { await sleep(500); writeFileSync(join(out, name + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64")); };
  /* Plays on autopilot to a moment, then stops time there. */
  const at = (dim, until) => run(`start(${dim}, { rand: seeded(4242) }); G.auto = true; while (G.mode === "play" && !(${until})) step(tick); const step1 = G.bpm; G.bpm = 0; G.auto = false; return 1;`);
  await shoot("0-home");
  const wall = "G.phase === 'run' && G.things.some(t => t.kind === 'wall' && !t.state && t.beat - G.beat < 1.3 && t.beat - G.beat > 1)";
  for (let d = 1; d <= 4; d++) { await at(d, `${wall} && G.phaseTime > 6`); await shoot(`${d}-play`); }
  for (let d = 2; d <= 4; d++) { await at(d, "G.phaseTime > 1.7"); await shoot(`${d}-grow`); }
  await run(`game.quit(); return 1;`);
  console.log("     pictures are in tests/shots/");
}

await send("Page.navigate", { url }); await sleep(1500);
await run(`return navigator.serviceWorker.ready.then(() => 1)`);
await send("Page.navigate", { url }); await sleep(2000);
server.closeAllConnections(); await new Promise(done => server.close(done));
await send("Page.reload"); await sleep(2500);
check(await run(`return G.mode === "home" && !!navigator.serviceWorker.controller`), "opens again with the server gone");

const closed = new Promise(done => chrome.once("exit", done));
await send("Browser.close"); await closed;
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nAll good");
process.exit(problems.length ? 1 : 0);
