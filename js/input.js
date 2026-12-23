/* One thumb drags, taps and swipes; a second finger taps through the 4th dimension.
   On a computer: arrows or A D to move, space to blink, up to flip, down to change slice. */
import { G, blink, flip, pause, resume, slice, steer } from "./game.js";

const TAP_MS = 240, TAP_PX = 14, SWIPE_PX = 44, SWIPE_MS = 160;

export function initInput(canvas) {
  let main = null;   // the first finger down
  const keys = new Set();

  canvas.addEventListener("pointerdown", e => {
    if (G.mode !== "play") return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (main) { G.dim >= 4 ? slice() : blink(); return; }
    main = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: 0, used: false, trail: [] };
    if (G.dim === 1) { blink(); main.used = true; }   // nothing to drag, so act at once
  });

  canvas.addEventListener("pointermove", e => {
    if (e.pointerId !== main?.id || G.mode !== "play") return;
    const dx = e.clientX - main.x, dy = e.clientY - main.y;
    main.x = e.clientX; main.y = e.clientY;
    main.moved += Math.hypot(dx, dy);
    steer(dx/Math.min(innerWidth, innerHeight*.6)*6.5);

    /* A swipe is a quick move mostly up or down. */
    main.trail.push({ t: e.timeStamp, dx, dy });
    while (main.trail[0].t < e.timeStamp - SWIPE_MS) main.trail.shift();
    const sx = main.trail.reduce((s, m) => s + m.dx, 0), sy = main.trail.reduce((s, m) => s + m.dy, 0);
    if (Math.abs(sy) > SWIPE_PX && Math.abs(sy) > Math.abs(sx)*1.5 && e.timeStamp > (main.lock ?? 0)) {
      sy < 0 ? flip() : slice();
      main.lock = e.timeStamp + 320; main.trail = []; main.used = true;
    }
  });

  const lift = e => {
    if (e.pointerId !== main?.id) return;
    if (e.type === "pointerup" && !main.used && main.moved < TAP_PX && e.timeStamp - main.t < TAP_MS) blink();
    main = null;
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);

  const held = () => { G.keys = (keys.has("arrowright") || keys.has("d")) - (keys.has("arrowleft") || keys.has("a")); };
  addEventListener("keydown", e => {
    const key = e.key.toLowerCase();
    if (key === "escape" || key === "p") { G.mode === "paused" ? resume() : pause(); return; }
    if (G.mode !== "play") return;
    if (key === " " || key.startsWith("arrow")) e.preventDefault();
    keys.add(key); held();
    if (e.repeat) return;
    if (key === " ") blink();
    else if (key === "arrowup" || key === "w") flip();
    else if (key === "arrowdown" || key === "s") slice();
  });
  addEventListener("keyup", e => { keys.delete(e.key.toLowerCase()); held(); });
  addEventListener("blur", () => { keys.clear(); held(); main = null; });
  addEventListener("contextmenu", e => e.preventDefault());
}
