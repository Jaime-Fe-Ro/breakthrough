/* Barriers. Each is a 4D solid, and the wall you meet is one slice of it.

   A slice has a direction n, three numbers on a sphere, set by the left thumb. The solid is three
   fields added up in the proportions of n:

     n.z * (a plain shape + c.z)  +  n.x * (a wave + c.x)  +  n.y * (the wave a quarter-turn on + c.y)

   Below zero is solid. At rest n is (0, 0, 1), the plain shape. A half-turn makes it (0, 0, -1), which
   swaps solid and gap exactly. In between the wave shows, and the thumb's direction moves it.
   The shader draws the same maths in shape() and slab(), shaders/scene.js: always change both. */
import { TAU, clamp, lerp, pick, rand } from "./util.js";
import { REACH, SHIP_R } from "./config.js";

export const HALF = 0, BAR = 1, HOLE = 2, CROSS = 3, DISC = 4, SLOT = 5, BLADES = 6;

/* Distance to the solid part of a plain shape, negative inside it. */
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
    default: return s.size - Math.min(Math.hypot(qx - s.off, qy), Math.hypot(qx + s.off, qy));   // TWIN
  }
}
const TWIN = 8;

/* The waves: arms around the centre, how fast they wind outward, stripes along x and y, and height.
   Height is about 1/steepness, which keeps the sum close to a real distance. */
const WAVES = [
  () => ({ arms: 1, wind: 0, kx: 0, ky: 0, amp: .62 }),                    // tilt: a side opens where you push
  () => ({ arms: 2, wind: 0, kx: 0, ky: 0, amp: .4 }),                     // twist: two wedges that spin
  () => ({ arms: 3, wind: 0, kx: 0, ky: 0, amp: .3 }),                     // propeller
  () => ({ arms: 0, wind: 6, kx: 0, ky: 0, amp: .2 }),                     // rings that travel outward
  () => ({ arms: pick([1, 2]), wind: pick([-1, 1])*5, kx: 0, ky: 0, amp: .22 }),   // spiral
  () => { const a = rand(0, TAU); return { arms: 0, wind: 0, kx: 5.5*Math.cos(a), ky: 5.5*Math.sin(a), amp: .2 }; },   // sliding bars
];
const STILL = { arms: 0, wind: 0, kx: 0, ky: 0, amp: 0 };

/* The three fields at a point, in the order of n. */
function fields(b, x, y, out, r = Math.hypot(x, y), angle = Math.atan2(y, x)) {
  const { wave: w, c } = b;
  const turn = w.arms*angle + w.wind*r + w.kx*x + w.ky*y, a = w.amp*(w.arms ? Math.min(r*1.6, 1) : 1);
  out[0] = a*Math.cos(turn) + c[0]; out[1] = a*Math.sin(turn) + c[1]; out[2] = shapeSD(b.shape, x, y) + c[2];
  return out;
}
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

/* The direction for a thumb position, u and v within a circle of radius 1. */
export function direction(u, v, reach) {
  const r = Math.hypot(u, v), angle = Math.PI*Math.min(1, r)*reach, s = r > 1e-6 ? Math.sin(angle)/r : 0;
  return [s*u, s*v, Math.cos(angle)];
}
/* How well a barrier is turned, 0 to 1. */
export const alignment = (b, n) => clamp((dot(b.best.n, n) + 1)/2, 0, 1);

/* A disc as nine points: its middle and eight around the edge. */
const DISC_POINTS = [[0, 0]];
for (let i = 0; i < 8; i++) DISC_POINTS.push([Math.cos(i/8*TAU), Math.sin(i/8*TAU)]);
const f = [0, 0, 0];
/* Is there room for a disc of this size here? */
export const isClear = (b, x, y, n, size) => DISC_POINTS.every(([dx, dy]) => dot(fields(b, x + dx*size, y + dy*size, f), n) > 0);

/* Places the ship can be, and ways the thumb can turn, for finding a way through. */
const SPOTS = [[0, 0]];
for (let r = .19; r < REACH; r += .19) for (let i = 0, n = Math.round(r*30); i < n; i++) SPOTS.push([r*Math.cos(i/n*TAU), r*Math.sin(i/n*TAU)]);
const TURNS = [[0, 0]];
for (const [r, n] of [[.25, 6], [.5, 8], [.75, 10], [1, 6]]) for (let i = 0; i < n; i++) TURNS.push([r*Math.cos(i/n*TAU), r*Math.sin(i/n*TAU)]);
const ENOUGH = 3;   // spots that must be open

/* Every point of a disc at every spot: x, y, distance and angle. Kept, as only a few sizes are used. */
const kept = new Map();
function pointsFor(size) {
  if (!kept.has(size)) kept.set(size, SPOTS.flatMap(([x, y]) => DISC_POINTS.map(([dx, dy]) => {
    const px = x + dx*size, py = y + dy*size;
    return [px, py, Math.hypot(px, py), Math.atan2(py, px)];
  })));
  return kept.get(size);
}
/* For each direction, how many spots are open and which has most room. The fields are worked out
   once per point; after that each direction is only a sum. */
const PER = DISC_POINTS.length, values = new Float32Array(SPOTS.length*PER*3);
function survey(b, directions, size) {
  pointsFor(size).forEach(([x, y, r, angle], i) => values.set(fields(b, x, y, f, r, angle), i*3));
  return directions.map(n => {
    let open = 0, most = 0, spot = 0;
    for (let i = 0; i < SPOTS.length; i++) {
      let room = 1e9;
      for (let j = i*PER*3, end = j + PER*3; j < end && room > 0; j += 3) room = Math.min(room, values[j]*n[0] + values[j + 1]*n[1] + values[j + 2]*n[2]);
      if (room <= 0) continue;
      open++;
      if (room > most) { most = room; spot = i; }
    }
    return { open, x: SPOTS[spot][0], y: SPOTS[spot][1], n };
  });
}
const margin = level => Math.round((SHIP_R + lerp(.11, .05, level))*100)/100;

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

/* A plain barrier, before the 4th dimension opens. level runs from 0 (roomy, simple) to 1 (tight, everything). */
export function makePlain(level) {
  for (let tries = 0; tries < 30; tries++) {
    const b = { shape: randomShape(level), wave: STILL, c: [0, 0, 0], needsTurn: false };
    const [rest] = survey(b, [[0, 0, 1]], SHIP_R + .045);
    if (rest.open >= ENOUGH) return { ...b, best: rest };
  }
  const b = { shape: { type: HALF, ang: rand(0, TAU), off: 0, size: 0 }, wave: STILL, c: [0, 0, 0], needsTurn: false };
  return { ...b, best: survey(b, [[0, 0, 1]], SHIP_R)[0] };
}

/* Finds a 4D barrier that can be passed with the given reach. before is the direction that suited the last
   one: when closed is true, this one has no way through there, so the thumb has to move.
   Higher levels leave fewer directions open, and keep the gaps smaller.
   A generator that pauses after each try, so the search can be spread over many ticks. */
export function* findSolid(level, reach, before, closed) {
  const rest = [0, 0, 1], from = before ?? rest, most = lerp(.6, .28, level);
  const directions = [...TURNS.map(([u, v]) => direction(u, v, reach)), from];
  let fallback = null, least = 1e9;
  let wave;
  for (let tries = 0; tries < 24; tries++) {
    if (tries%8 === 0) wave = pick(WAVES)();   // a few goes at each, so the easy ones to fit don't take over
    const a = rand(0, TAU), side = rand(.05, .3 + .35*(1 - reach));
    const b = { shape: randomShape(level), wave, c: [side*Math.cos(a), side*Math.sin(a), rand(-.35 - .3*(1 - reach), .12)], needsTurn: closed };
    const ways = survey(b, directions, margin(level)), start = ways.pop();
    const worth = w => w.open*(1 - .6*Math.acos(clamp(dot(w.n, from), -1, 1))/Math.PI);   // open, but not a long way round
    const best = ways.reduce((x, y) => worth(y) > worth(x) ? y : x), share = ways.filter(w => w.open >= ENOUGH).length/ways.length;
    yield;
    if (best.open < ENOUGH) continue;
    const vanishes = Math.max(0, Math.max(...ways.map(w => w.open))/SPOTS.length - lerp(.6, .4, level));   // some wall must be left to steer round
    const isClosed = start.open === 0, wrong = (closed && !isClosed ? 1 : 0) + Math.max(0, share - most - .1) + vanishes;
    b.best = best; b.needsTurn = isClosed;
    if (!wrong) return b;
    if (wrong < least) { least = wrong; fallback = b; }
  }
  return fallback ?? makePlain(.2);
}
