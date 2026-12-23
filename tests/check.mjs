/* Opens the game in headless Chrome and checks that it still works. No packages needed.

     node tests/check.mjs           checks only
     node tests/check.mjs --shots   also saves pictures of each section to tests/shots/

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
    const [{ G, jump, startRun, steer, step }, { dev }, { draw, gl, program }, { DEMO, ROAD }, { shapeSD }, { BUILT, END }, { SHAPE }, { FULL_SCREEN }] =
      await Promise.all(["game", "settings", "render", "config", "shapes", "sections/index", "shaders/barrier", "shaders/common"].map(f => import("${url}js/" + f + ".js")));
    const el = id => document.getElementById(id), tick = .0125;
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
check(await run(`return G.mode === "home" && G.minute > DEMO[0]`), "opens, with the demo flying behind the menu");

const press = async (x, y) => { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(400); };
const settingsAt = await run(`const r = el("openSettings").getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2];`);
await press(...settingsAt);
const opened = await run(`const open = !el("options").hidden && G.mode === "home"; el("closeSettings").click(); return open;`);
await press(30, 400);
check(opened && await run(`return G.mode === "play" && G.section.id === "road"`), "a tap anywhere starts a run, except on Settings");

/* The whole course */
const flown = await run(`
  dev.auto = true;
  const runs = [];
  for (let i = 0; i < 8; i++) {
    startRun(0); let time = 0, lives = 3, seen = new Set();
    while (G.mode === "play" && time < 900) { step(tick); time += tick; if (G.mode === "play") { lives = Math.min(lives, G.lives); seen.add(G.section.id); } }
    runs.push({ time: Math.round(time), lives, seen: [...seen].join(), ended: !el("next").hidden });
  }
  dev.auto = false;
  return runs;`);
check(flown.every(r => r.lives === 3), "autopilot plays 8 whole runs unhurt, so there is always a way through: " + flown.map(r => `${r.lives} lives`).join(", "));
check(flown.every(r => r.seen === "road,walls,takeoff,comeup" && r.ended), "a run goes through every section, then shows what comes next");
check(flown.every(r => r.time > 590 && r.time < 660), `that takes about ten minutes (${flown.map(r => r.time).join(", ")} s)`);
check(await run(`const steps = el("nextSteps").children.length; el("closeNext").click(); el("openSettings").click(); el("openNext").click(); const same = el("nextSteps").children.length;
  el("closeNext").click(); return steps > 0 && steps === same && !el("home").hidden;`), "what comes next also opens from Settings");

/* Each section's own rules */
const push = (minute, x, y, seconds = 4) => run(`dev.clear = true; startRun(${minute}); let high = 0;
  for (let t = 0; t < ${seconds}; t += tick) { steer(${x}*tick, ${y}*tick); step(tick); high = Math.max(high, Math.abs(G.a)); }
  dev.clear = false; return { x: G.x, y: G.y, r: Math.hypot(G.x, G.y), high, tall: G.tall };`);
const road = await push(1, 1, -1);
check(Math.abs(road.high - await run(`return ROAD`)) < .01 && road.r > .9 && road.tall === 0, "on the road the ship is a flat square that only moves side to side");
const heights = []; for (const m of [2, 3.2, 4.2, 5.2]) heights.push(await push(m, 1, -1));
check(heights.every((h, i) => !i || h.high > heights[i - 1].high + .2 && h.tall > heights[i - 1].tall), `it can climb higher and higher, and grows taller as it does (${heights.map(h => `${h.high.toFixed(1)} rad, ${h.tall.toFixed(2)}`).join("; ")})`);
check(await run(`dev.clear = true; startRun(6); let turned = 0, last = 0;
  for (let t = 0; t < 8; t += tick) { steer(Math.cos(G.a)*tick, -Math.sin(G.a)*tick); step(tick); turned += Math.atan2(Math.sin(G.a - last), Math.cos(G.a - last)); last = G.a; }
  dev.clear = false; return turned > 6.5 && Math.hypot(G.x, G.y) > .8;`), "by the sixth minute it can go all the way round");
const wall = await push(6.5, 0, -.1), air = await push(7.2, 0, -.1);
check(wall.r > .85 && air.r < .3 && air.tall === 1, "only after takeoff can the cube reach the middle");
const low = await run(`const lasted = [];
  for (let i = 0; i < 5; i++) { startRun(3.7); while (G.mode === "play" && G.minute < 6) { const n = G.things.find(t => t.way && t.z > G.dist - .4), a = Math.max(-ROAD, Math.min(ROAD, n?.way.a ?? 0)); G.tx = Math.sin(a); G.ty = -Math.cos(a); step(tick); } lasted.push(G.mode === "play" ? 999 : Math.round((G.minute - 3.7)*60)); }
  return lasted;`);
check(low.every(s => s < 60), `staying on the road in the walls section does not last (${low.join(", ")} s)`);
check(await run(`dev.auto = true; startRun(7.9);
  for (let t = 0; t < 60; t += tick) { G.things = G.things.filter(t => t.kind !== "key"); step(tick); }
  const waited = G.section.id === "takeoff" && !G.things.some(t => t.kind === "door");
  let door = false; for (let t = 0; t < 60 && G.section.id === "takeoff"; t += tick) { step(tick); door ||= G.things.some(t => t.kind === "door"); }
  dev.auto = false; return waited && door && G.section.id === "comeup" && !G.key;`), "without the key takeoff goes on; with it, the door comes and opens the next section");

const idle = await run(`const times = []; for (let i = 0; i < 5; i++) { startRun(0); while (G.mode !== "over") { const m = G.minute; step(tick); if (G.mode === "over") times.push(Math.round(m*60)); } } return times;`);
check(idle.every(t => t > 3 && t < 60), `a player who never moves is out within a minute (${idle.join(", ")} s)`);
check(await run(`const shapes = []; for (let type = 0; type <= 8; type++) for (let i = 0; i < 4; i++) shapes.push({ type, ang: Math.random()*6.3, off: Math.random()*.6, size: .1 + Math.random()*.4 });
  const N = 48, { p, set } = program(FULL_SCREEN, "#version 300 es\\nprecision highp float; out vec4 frag; uniform vec4 s;" + SHAPE + "void main(){ float d = shape(s, gl_FragCoord.xy/24. - 1.); frag = vec4(vec3(clamp(d*.25 + .5, 0., 1.)), 1.); }");
  const tex = gl.createTexture(), fb = gl.createFramebuffer(), out = new Uint8Array(N*N*4); let worst = 0;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, N, N); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.viewport(0, 0, N, N); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(p);
  for (const s of shapes) { set.s(s.type, s.ang, s.off, s.size); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out);
    for (let i = 0; i < N*N; i++) worst = Math.max(worst, Math.abs(out[i*4]/255 - Math.min(1, Math.max(0, shapeSD(s, (i%N + .5)/24 - 1, (Math.floor(i/N) + .5)/24 - 1)*.25 + .5)))); }
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex); return worst < .01;`), "barriers are drawn exactly where they are hit");

const touch = (type, ...points) => send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
for (const x of [280, 60]) {
  await run(`dev.clear = true; startRun(7.5); G.tx = G.ty = 0;`);
  await touch("touchStart", [x, 600]); await touch("touchMove", [x + 30, 600]); await touch("touchMove", [x + 60, 600]); await touch("touchEnd");
  check(await run(`dev.clear = false; return G.tx > .2;`), `a finger on the ${x > 195 ? "right" : "left"} steers`);
}

check(await run(`const seen = id => el(id).getClientRects().length > 0, both = () => seen("devBtn") + seen("dev");
  startRun(0); const off = both(); el("devOn").click(); const on = both();
  el("devAuto").click(); el("devHide").click(); const hidden = both(), kept = dev.auto;
  el("pause").click(); el("devShow").click(); el("resume").click(); const back = both();
  const sections = [G.section.id]; for (let i = 1; i < BUILT.length; i++) { el("devNext").click(); sections.push(G.section.id); }
  el("devNext").click(); step(tick); const ended = !el("next").hidden; el("closeNext").click();
  el("devOn").click();
  return [off, on, hidden, back].join() === "0,2,0,2" && kept && !dev.auto && sections.join() === BUILT.map(s => s.id).join() && ended;`), "dev tools can skip through the sections, and be hidden mid-run and brought back");

const sw = readFileSync(join(root, "sw.js"), "utf8");
const missing = ["js", "js/shaders", "js/sections", "fonts"].flatMap(d => readdirSync(join(root, d)).filter(f => /\.(js|woff2)$/.test(f)).map(f => `${d}/${f}`)).filter(f => !sw.includes(`"${f}"`));
check(!missing.length, "sw.js lists every file" + (missing.length ? ": add " + missing.join(", ") : ""));

if (process.argv.includes("--shots")) {
  const out = join(root, "tests", "shots");
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith(".png")) rmSync(join(out, f));
  const shoot = async name => { await sleep(300); writeFileSync(join(out, name + ".png"), Buffer.from((await send("Page.captureScreenshot")).data, "base64")); };
  for (const m of [.1, .5, 1.5, 2.7, 3.2, 3.8, 4.5, 5.2, 6, 6.8, 7.01, 7.15, 7.4, 7.7, 8.3, 9, 9.7]) {
    await run(`dev.auto = true; startRun(Math.max(0, ${m} - .15)); while (G.minute < ${m}) step(tick); dev.auto = false; dev.speed = 0;`);
    await shoot(`${m.toFixed(2)}`);
    await run(`dev.speed = 1;`);
  }
  await run(`dev.auto = true; startRun(7.9); for (let t = 0; t < 60 && !G.things.some(t => t.kind === "key"); t += tick) step(tick); while (G.things.find(t => t.kind === "key").z - G.dist > 7) step(tick); dev.auto = false; dev.speed = 0;`);
  await shoot("key");
  for (const ahead of [24, 13]) {
    await run(`dev.auto = true; dev.speed = 1; const door = () => G.things.find(t => t.kind === "door"); for (let t = 0; t < 90 && !(door()?.z - G.dist < ${ahead}); t += tick) step(tick); dev.auto = false; dev.speed = 0;`);
    await shoot(`door-${ahead}`);
  }
  await run(`dev.speed = 1; startRun(0); jump(END); step(tick);`); await shoot("menu-next");
  await run(`el("closeNext").click();`); await shoot("menu-home");
  await run(`el("openSettings").click();`); await shoot("menu-settings");
  await run(`el("closeSettings").click(); startRun(3.4); while (G.mode !== "over") step(tick);`); await shoot("menu-over");
  console.log("     pictures are in tests/shots/");
}

await run(`return navigator.serviceWorker.ready.then(() => 1)`);
const opens = () => run(`return G.mode === "home" && G.minute > DEMO[0] && !!navigator.serviceWorker.controller`);
for (const visit of ["second", "third"]) { await send("Page.navigate", { url }); await sleep(2500); check(await opens(), `opens a ${visit} time, online`); }
server.closeAllConnections(); await new Promise(done => server.close(done));
await send("Page.reload"); await sleep(2500);
check(await opens(), "opens again with the server gone");

await finish();
console.log(problems.length ? `\n${problems.length} problem(s)` : "\nAll good");
process.exit(problems.length ? 1 : 0);
