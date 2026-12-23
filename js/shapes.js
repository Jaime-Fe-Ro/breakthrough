/* Barrier shapes: a type, an angle, an offset and a size.
   shapeSD() gives the distance to the solid part, negative inside it.
   The shader draws the same maths in shape(), shaders/scene.js: always change both. */
import { TAU, clamp, lerp, pick, rand } from "./util.js";
import { REACH, SHIP_R } from "./config.js";

export const HALF = 0, BAR = 1, HOLE = 2, CROSS = 3, DISC = 4, SLOT = 5, BLADES = 6, SEALED = 7, TWIN = 8;

export function shapeSD(s, x, y) {
  const c = Math.cos(s.ang), n = Math.sin(s.ang), qx = c*x + n*y, qy = -n*x + c*y;
  switch (s.type) {
    case HALF: return qx - s.off;
    case BAR: return Math.abs(qx - s.off) - s.size;
    case HOLE: return s.size - Math.hypot(qx - s.off, qy);
    case CROSS: return Math.min(Math.abs(qx), Math.abs(qy)) - s.size;
    case DISC: return Math.hypot(qx, qy) - s.size;
    case SLOT: return s.size - Math.abs(qx - s.off);
    case BLADES: {
      const t = TAU/3, m = Math.atan2(qy, qx) + t/2;
      return Math.hypot(qx, qy)*Math.abs(Math.sin(m - t*Math.floor(m/t) - t/2)) - s.size;
    }
    case TWIN: return s.size - Math.min(Math.hypot(qx - s.off, qy), Math.hypot(qx + s.off, qy));
    default: return -.5;   // SEALED
  }
}

/* A hyperspace barrier has slice A at w = 0 and slice B at w = 1. */
export const barrierSD = (b, x, y, w) => b.B ? lerp(shapeSD(b.A, x, y), shapeSD(b.B, x, y), w) : shapeSD(b.A, x, y);

/* Places the ship can be, for checking that a shape is passable and for the autopilot. */
export const SPOTS = [[0, 0]];
for (let r = .16; r < REACH; r += .16) {
  const n = Math.round(r*36);
  for (let i = 0; i < n; i++) SPOTS.push([r*Math.cos(i/n*TAU), r*Math.sin(i/n*TAU)]);
}
const passable = s => SPOTS.filter(([x, y]) => shapeSD(s, x, y) > SHIP_R + .045).length >= 4;

export const sealed = () => ({ type: SEALED, ang: 0, off: 0, size: 0 });
export const wideHole = () => ({ type: HOLE, ang: rand(0, TAU), off: .2, size: .5 });

/* A random passable shape. level runs from 0 (roomy, simple) to 1 (tight, everything). */
export function makeShape(level) {
  const kinds = [HALF, BAR, DISC];
  if (level > .12) kinds.push(SLOT, HALF);
  if (level > .25) kinds.push(HOLE, CROSS, TWIN);
  if (level > .4) kinds.push(BLADES, HOLE, CROSS);
  const tight = clamp(level, 0, 1);
  for (let tries = 0; tries < 30; tries++) {
    const s = { type: pick(kinds), ang: rand(0, TAU), off: 0, size: 0 };
    switch (s.type) {
      case HALF: s.off = lerp(rand(0, .12), rand(.15, .42), tight); break;
      case BAR: s.size = lerp(.2, .34, tight); s.off = rand(-.15, .15); break;
      case DISC: s.size = lerp(.4, .58, tight); break;
      case SLOT: s.size = lerp(.34, .22, tight); s.off = rand(-.5, .5); break;
      case HOLE: s.size = lerp(.42, .27, tight); s.off = rand(.2, .6); break;
      case TWIN: s.size = lerp(.34, .24, tight); s.off = rand(.42, .6); break;
      case CROSS: s.size = lerp(.09, .17, tight); break;
      case BLADES: s.size = lerp(.1, .17, tight); break;
    }
    if (passable(s)) return s;
  }
  return { type: HALF, ang: rand(0, TAU), off: 0, size: 0 };
}
