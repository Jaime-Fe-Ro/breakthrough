/* Touch, mouse and keyboard. The right thumb steers and the left one turns through the 4th dimension.
   With a mouse, the left button steers and the right one turns; arrow keys steer and WASD turns. */
import { $ } from "./util.js";
import { G, on, pauseRun, resumeRun, steer, turn } from "./game.js";

const view = $("view"), keys = new Set();
const fingers = new Map();   // pointer id -> { x, y, move }, where move is steer or turn

view.addEventListener("pointerdown", e => {
  if (G.mode !== "play") return;
  e.preventDefault();
  try { view.setPointerCapture(e.pointerId); } catch {}
  const left = e.pointerType === "mouse" ? e.button === 2 : e.clientX < innerWidth/2;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, move: left ? turn : steer });
});
view.addEventListener("pointermove", e => {
  const finger = fingers.get(e.pointerId);
  if (!finger) return;
  const width = Math.min(innerWidth, innerHeight*.72), dx = e.clientX - finger.x, dy = e.clientY - finger.y;
  finger.x = e.clientX; finger.y = e.clientY;
  if (G.mode === "play") finger.move(dx/width, dy/width);
});
const lift = e => fingers.delete(e.pointerId);
view.addEventListener("pointerup", lift);
view.addEventListener("pointercancel", lift);

/* Keep the page still, except inside menus and the dev panel. */
addEventListener("contextmenu", e => e.preventDefault());
document.addEventListener("touchmove", e => { if (!e.target.closest?.(".screen, .dev")) e.preventDefault(); }, { passive: false });

function readKeys() {
  const held = (...names) => names.some(k => keys.has(k));
  G.keyX = held("arrowright") - held("arrowleft");
  G.keyY = held("arrowdown") - held("arrowup");
  G.keyU = held("d") - held("a");
  G.keyV = held("s") - held("w");
}
function releaseAll() { fingers.clear(); keys.clear(); readKeys(); }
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
