/* The shapes of barriers, and where there is room to pass them. The shader draws the same maths in
   shaders/barrier.js: always change both. The check script compares them. */
import { REACH, SHIP_R } from "./config.js";
import { TAU, clamp, lerp, pick, rand } from "./util.js";

export const HALF = 0, BAR = 1, HOLE = 2, CROSS = 3, DISC = 4, SLOT = 5, BLADES = 6, TWIN = 7, DOORWAY = 8;

/* Distance to the solid part, negative inside it. */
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
    default: return s.size - Math.hypot(qx, qy);   // DOORWAY
  }
}

/* A disc as nine points: its middle and eight around the edge. */
const DISC_POINTS = [[0, 0]];
for (let i = 0; i < 8; i++) DISC_POINTS.push([Math.cos(i/8*TAU), Math.sin(i/8*TAU)]);
/* How far the ship is from hitting, when it is this size. Below zero is a hit. */
export const roomAt = (shape, x, y, size) => Math.min(...DISC_POINTS.map(([dx, dy]) => shapeSD(shape, x + dx*size, y + dy*size)));

/* Places the ship can be, for finding a way through. */
const SPOTS = [[0, 0]];
for (let r = .19; r < REACH; r += .19) for (let i = 0, n = Math.round(r*30); i < n; i++) SPOTS.push([r*Math.cos(i/n*TAU), r*Math.sin(i/n*TAU)]);
const ENOUGH = 3;   // spots that must be open

function randomShape(level) {
  const kinds = [HALF, BAR, DISC], tight = clamp(level, 0, 1);
  if (level > .12) kinds.push(SLOT, HALF);
  if (level > .25) kinds.push(HOLE, CROSS, TWIN);
  if (level > .4) kinds.push(BLADES, HOLE, CROSS);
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
  return s;
}

/* A shape with room to pass, and the best way through. level runs from 0 (roomy, simple) to 1 (tight, everything). */
export function makeBarrier(level, given) {
  for (let tries = 0; tries < 30; tries++) {
    const shape = given ?? randomShape(level);
    let open = 0, most = 0, way = null;
    for (const [x, y] of SPOTS) {
      const room = roomAt(shape, x, y, SHIP_R + .045);
      if (room <= 0) continue;
      open++;
      if (room > most) { most = room; way = { x, y }; }
    }
    if (open >= ENOUGH) return { shape, way };
  }
  return makeBarrier(0, { type: HOLE, ang: 0, off: 0, size: .5 });
}
