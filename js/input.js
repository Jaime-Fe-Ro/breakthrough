/* Touch, mouse and keyboard. One finger steers, anywhere on the screen. */
import { $ } from "./util.js";
import { G, on, pauseRun, resumeRun, steer } from "./game.js";

const view = $("view"), keys = new Set();
let finger = null;   // { id, x, y }

view.addEventListener("pointerdown", e => {
  if (G.mode !== "play" || finger) return;
  e.preventDefault();
  try { view.setPointerCapture(e.pointerId); } catch {}
  finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
view.addEventListener("pointermove", e => {
  if (e.pointerId !== finger?.id) return;
  const width = Math.min(innerWidth, innerHeight*.72), dx = e.clientX - finger.x, dy = e.clientY - finger.y;
  finger.x = e.clientX; finger.y = e.clientY;
  if (G.mode === "play") steer(dx/width, dy/width);
});
const lift = e => { if (e.pointerId === finger?.id) finger = null; };
view.addEventListener("pointerup", lift);
view.addEventListener("pointercancel", lift);

/* Keep the page still, except inside menus and the dev panel. */
addEventListener("contextmenu", e => e.preventDefault());
document.addEventListener("touchmove", e => { if (!e.target.closest?.(".screen, .dev")) e.preventDefault(); }, { passive: false });

function readKeys() {
  const held = (...names) => names.some(k => keys.has(k));
  G.keyX = held("arrowright", "d") - held("arrowleft", "a");
  G.keyY = held("arrowdown", "s") - held("arrowup", "w");
}
function releaseAll() { finger = null; keys.clear(); readKeys(); }
addEventListener("keydown", e => {
  const key = e.key.toLowerCase();
  if (key === "escape" || key === "p") { G.mode === "paused" ? resumeRun() : pauseRun(); return; }
  if (G.mode !== "play" || e.target.closest?.(".dev")) return;
  if (key.startsWith("arrow")) e.preventDefault();
  keys.add(key); readKeys();
});
addEventListener("keyup", e => { keys.delete(e.key.toLowerCase()); readKeys(); });
addEventListener("blur", releaseAll);
on("start", releaseAll);
on("resume", releaseAll);
