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
    const { G, step, startRun, jump } = await import("${url}js/game.js"), { dev } = await import("${url}js/settings.js"), { draw } = await import("${url}js/render.js");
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
check(await run(`return G.mode === "home" && G.dist > 438`), "opens, with the demo flying behind the menu");

const flown = await run(`
  dev.auto = true;
  const depths = [];
  for (let i = 0; i < 8; i++) { startRun(0); while (G.dist < 4000 && G.mode === "play") step(.0125); depths.push(Math.floor(G.dist) + " m with " + G.lives + " lives"); }
  dev.auto = false;
  return depths;`);
check(flown.every(d => d === "4000 m with 3 lives"), "autopilot clears 8 runs to 4000 m unhurt, so barriers are passable" + (flown.every(d => d.startsWith("4000 m with 3")) ? "" : ": " + flown.join(", ")));

const idle = await run(`startRun(0); for (let i = 0; i < 40000 && G.mode !== "over"; i++) step(.0125); return document.getElementById("overDepth").textContent;`);
check(idle > 0 && idle < 200, `a player who never moves is out early (${idle} m)`);

const touch = (type, ...points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
await run(`startRun(1150);`);
await touch("touchStart", [150, 600]); await touch("touchMove", [190, 600]); await touch("touchMove", [230, 600]); await touch("touchEnd");
check(await run(`return G.tx > .2 && G.phase === 0`), "dragging steers without phasing");
await touch("touchStart", [150, 600]); await touch("touchEnd");
check(await run(`return G.phase === 1`), "a tap phases");

const sw = readFileSync(join(root, "sw.js"), "utf8");
const missing = ["js", "js/shaders", "fonts"].flatMap(d => readdirSync(join(root, d)).filter(f => /\.(js|woff2)$/.test(f)).map(f => `${d}/${f}`)).filter(f => !sw.includes(`"${f}"`));
check(!missing.length, "sw.js lists every file" + (missing.length ? ": add " + missing.join(", ") : ""));

if (process.argv.includes("--shots")) {
  const out = join(root, "tests", "shots");
  mkdirSync(out, { recursive: true });
  for (const depth of [60, 300, 480, 650, 850, 1000, 1080, 1160, 1450, 1900, 2600, 3400]) {
    await run(`dev.auto = true; startRun(0); jump(${depth}); for (let i = 0; i < 160; i++) step(.0125); dev.auto = false; dev.speed = 0;
      document.getElementById("toast").classList.remove("show");`);
    await sleep(350);
    writeFileSync(join(out, String(depth).padStart(4, "0") + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    await run(`dev.speed = 1;`);
  }
  console.log("     pictures are in tests/shots/");
}

await run(`return navigator.serviceWorker.ready.then(() => 1)`);
const opens = () => run(`return G.mode === "home" && G.dist > 438 && !!navigator.serviceWorker.controller`);
for (const visit of ["second", "third"]) { await send("Page.navigate", { url }); await sleep(2500); check(await opens(), `opens a ${visit} time, online`); }
server.closeAllConnections(); await new Promise(done => server.close(done));
await send("Page.reload"); await sleep(2500);
check(await opens(), "opens again with the server gone");

await finish();
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nAll good");
process.exit(problems.length ? 1 : 0);
