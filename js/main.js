/* Start-up, the frame loop and the few menus. Add ?dev to the address to unlock every dimension,
   jump with keys 1 to 4, toggle the autopilot with 0 and no damage with 9. */
import { G, on, pause, quit, resume, start, step } from "./game.js";
import { initInput } from "./input.js";
import { settings, write } from "./settings.js";
import { wake } from "./sound.js";
import { draw, initView } from "./view.js";

const $ = id => document.getElementById(id);
const dev = new URLSearchParams(location.search).has("dev");
const STEP = 1/120;

let startDim = 1, startedAt = 1, loop = 0, endedAt = 0;

function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  $("pause").hidden = id !== null;
}
function play(dim, again = 0) {
  if (performance.now() - endedAt < 600) return;   // a last tap of the run should not restart it
  wake();
  startedAt = dim; loop = again;
  start(dim, { loop });
}

/* The dimensions you have reached can be started from, each shown by its number. */
function drawStarts() {
  const open = dev ? 4 : settings.reached;
  startDim = Math.min(startDim, open);
  $("starts").replaceChildren(...[1, 2, 3, 4].map(d => {
    const b = document.createElement("button");
    b.textContent = d + "D"; b.disabled = d > open;
    b.setAttribute("aria-pressed", d === startDim);
    b.onclick = () => { startDim = d; drawStarts(); };
    return b;
  }));
  $("best").textContent = settings.best ? "Best " + clock(settings.best) : "";
}
const clock = s => `${Math.floor(s/60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

on("grow", dim => { if (dim > settings.reached && !dev) { settings.reached = dim; write("reached", dim); } });
on("hit", () => navigator.vibrate?.(120));
on("corner", () => navigator.vibrate?.(25));
on("over", () => { endedAt = performance.now(); show("over"); });
on("won", () => {
  endedAt = performance.now();
  const seconds = G.time;
  if (startedAt === 1 && loop === 0 && !dev && (!settings.best || seconds < settings.best)) { settings.best = seconds; write("best", seconds); }
  $("wonTime").textContent = clock(seconds);
  show("won");
});
on("start", () => show(null));
on("pause", () => show("paused"));
on("resume", () => show(null));
on("quit", () => { drawStarts(); show("home"); });

$("home").addEventListener("click", e => { if (!e.target.closest("button, label")) play(startDim); });
$("play").onclick = () => play(startDim);
$("again").onclick = () => play(G.dim);          // back to the dimension you were in
$("overHome").onclick = () => quit();
$("faster").onclick = () => play(1, loop + 1);
$("wonHome").onclick = () => quit();
$("pause").onclick = () => pause();
$("resume").onclick = () => { wake(); resume(); };
$("quit").onclick = () => quit();
for (const key of ["sound", "calm"]) {
  $(key).checked = settings[key];
  $(key).onchange = () => { settings[key] = $(key).checked; write(key, settings[key]); };
}
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
addEventListener("keydown", e => {
  if (e.key === "Enter" && G.mode === "home" && !e.target.closest("button, input")) play(startDim);
  if (!dev) return;
  if ("1234".includes(e.key)) play(+e.key);
  if (e.key === "0") G.auto = !G.auto;
  if (e.key === "9") G.safe = !G.safe;
});

initView($("view"));
initInput($("view"));
drawStarts();
show("home");

let before = performance.now(), owed = 0;
requestAnimationFrame(function frame(now) {
  owed = Math.min(owed + (now - before)/1000, .1); before = now;
  while (owed >= STEP) { step(STEP); owed -= STEP; }
  draw(now);
  requestAnimationFrame(frame);
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
