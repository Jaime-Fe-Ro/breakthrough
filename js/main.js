/* Breakthrough. Starts everything and runs the frame loop. */
import { $ } from "./util.js";
import { G, on, pauseRun, startDemo, step } from "./game.js";
import { draw, gl, setupGL, tuneResolution } from "./render.js";
import { updateSound } from "./sound.js";
import { updateHud } from "./ui.js";
import { updateDev } from "./dev.js";
import "./input.js";

const TICK = .0125;   // seconds; small steps keep hits fair at any frame rate

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last;
  last = now;
  if (gl.isContextLost()) return;
  updateDev(ms);
  if (G.mode !== "paused") {
    tuneResolution(ms);
    for (let left = Math.min(ms/1000, .05); left > 0; left -= TICK) step(Math.min(left, TICK));
    updateSound(); updateHud();
  }
  draw();
}

const buzz = pattern => { try { navigator.vibrate?.(pattern); } catch {} };
on("light", () => buzz(5));
on("tab", () => buzz([20, 40, 20]));
on("jump", last => buzz(last ? [15, 30, 15, 30, 60] : 15));
on("land", () => buzz(12));
on("failed", () => buzz([60, 40, 120]));
on("pass", close => { if (close) buzz(5); });
on("blocked", () => buzz(20));
on("hit", () => buzz([40, 30, 70]));

if (gl) {
  $("view").addEventListener("webglcontextlost", e => { e.preventDefault(); pauseRun(); });
  $("view").addEventListener("webglcontextrestored", setupGL);
  setupGL();
  startDemo();
  requestAnimationFrame(now => { last = now; frame(now); });
} else {
  $("home").hidden = true; $("nogl").hidden = false;
}

if ("serviceWorker" in navigator) {
  const { serviceWorker } = navigator, updating = !!serviceWorker.controller;
  serviceWorker.register("sw.js").catch(() => {});
  /* When files were added or removed, the old game opens once more while the new one downloads. Swap it in, but never during a run. */
  serviceWorker.addEventListener("controllerchange", () => { if (updating && G.mode === "home") location.reload(); });
}
