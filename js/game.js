/* The rules: input, movement, hits, corners and the jumps between dimensions. It never touches the
   page; it sends events. Time only moves in step(), so tests can play whole runs. */
import { DIMS, next } from "./levels.js";
import { FACE, RING, apart, clamp, mod, shipCells } from "./world.js";

export const BLINK = .34, COOL = .55, GRACE = .07;   // seconds
export const MORPH = 3.2;                            // seconds spent growing a dimension
const LEAD = 5;                                      // beats of calm after growing
export const AHEAD = 9;                              // beats of the course that exist at once
const KEY_SPEED = 10;                                // cells a second on the keyboard

export const G = { mode: "home" };
const listeners = {};
export const on = (name, fn) => (listeners[name] ??= []).push(fn);
const emit = (name, data) => listeners[name]?.forEach(fn => fn(data));

export function reset(rand = Math.random) {
  Object.assign(G, {
    mode: "home", dim: 0, from: 0, phase: "run", phaseTime: 0, time: 0, beat: 0, bpm: 100,
    u: 2, tu: 2, w: 0, keys: 0, things: [], path: null, rand,
    count: 0, need: 1, lives: 3, hurt: 0, blink: 0, cool: 0, loop: 0, auto: false, safe: false,
  });
}
reset();

/* Starts a run by growing into dimension `dim`. */
export function start(dim = 1, { loop = 0, rand } = {}) {
  reset(rand);
  G.mode = "play"; G.loop = loop;
  emit("start");
  grow(dim);
}

function grow(dim) {
  G.from = dim - 1; G.dim = dim;
  G.phase = "morph"; G.phaseTime = 0;
  G.things = []; G.count = 0; G.need = DIMS[dim].need;
  G.bpm = DIMS[dim].bpm*(1 + .1*G.loop);
  G.lives = Math.min(3, G.lives + 1); G.hurt = 0; G.blink = G.cool = 0; G.w = 0;
  G.u = G.tu = dim < 3 ? 2 : mod(Math.floor(mod(G.u)/FACE)*FACE + 2);   // settle in the middle of a face
  emit("grow", dim);
}

/* ---------- Input ---------- */
const playing = () => G.mode === "play";

/* Sideways, in cells. */
export function steer(cells) {
  if (!playing() || G.dim < 2) return;
  G.tu = G.dim === 2 ? clamp(G.tu + cells, .5, FACE - .5) : G.tu + cells;
}
export function blink() {
  if (!playing() || G.cool > 0) return false;
  G.blink = BLINK; G.cool = COOL;
  emit("blink");
  return true;
}
/* Jump to the face opposite. */
export function flip() {
  if (!playing() || G.dim < 3 || G.phase !== "run") return;
  G.u += RING/2; G.tu += RING/2;
  emit("flip");
}
/* Step through the 4th dimension. */
export function slice() {
  if (!playing() || G.dim < 4 || G.phase !== "run") return;
  G.w = 1 - G.w;
  emit("slice");
}
export function pause() { if (playing()) { G.mode = "paused"; emit("pause"); } }
export function resume() { if (G.mode === "paused") { G.mode = "play"; emit("resume"); } }
export function quit() { reset(); emit("quit"); }

/* ---------- Time ---------- */
export function step(dt) {
  if (!playing()) return;
  const before = G.beat;
  G.time += dt; G.phaseTime += dt;
  G.beat += dt*G.bpm/60;
  if (Math.floor(G.beat*2) !== Math.floor(before*2)) emit("tick", Math.floor(G.beat*2));
  G.blink = Math.max(0, G.blink - dt); G.cool = Math.max(0, G.cool - dt); G.hurt = Math.max(0, G.hurt - dt);

  if (G.auto) pilot();
  if (G.keys) steer(G.keys*KEY_SPEED*dt);
  const slide = clamp(G.tu - G.u, -26*dt, 26*dt);
  G.u += slide;

  if (G.phase === "morph") {
    if (G.phaseTime >= MORPH) {
      G.phase = "run"; G.phaseTime = 0;
      G.path = { beat: Math.ceil(G.beat) + LEAD - 2, u: G.dim < 3 ? 2 : mod(Math.round(G.u)), w: 0, count: 0 };
      emit("ready", G.dim);
    }
    return;
  }

  while (G.path.beat < G.beat + AHEAD) G.things.push(next(G.dim, G.path, G.rand));
  const grace = GRACE*G.bpm/60;
  for (const t of G.things) {
    if (t.state || G.beat < t.beat) continue;
    if (t.kind === "corner") {
      if (G.blink <= 0 && t.w === G.w && Math.abs(apart(G.u, t.u)) < .9) collect(t);
      else if (G.beat > t.beat + grace) t.state = -1;
    } else if (G.blink > 0 || !(t.masks[G.w] & shipCells(G.u))) t.state = 1;
    else if (G.beat > t.beat + grace) hit(t);        // a tap a moment late still counts
    if (G.phase !== "run" || !playing()) return;
  }
  G.things = G.things.filter(t => G.beat < t.beat + 1.5);
}

function collect(t) {
  t.state = 2; G.count++;
  emit("corner", G.count);
  if (G.count < G.need) return;
  if (G.dim < 4) grow(G.dim + 1);
  else { G.mode = "won"; emit("won"); }
}
function hit(t) {
  t.state = -1;
  if (G.hurt > 0 || G.safe) return;
  G.lives--; G.hurt = 1.2;
  emit("hit");
  if (G.lives <= 0) { G.mode = "over"; emit("over"); }
}

/* Follows the way the course left. Used by the tests and by ?dev. */
function pilot() {
  const t = G.things.find(t => !t.state && t.beat > G.beat - .05);
  if (!t) return;
  const seconds = (t.beat - G.beat)*60/G.bpm;
  if (t.way.blink) { if (seconds < .12) blink(); return; }
  let d = G.dim === 2 ? t.way.u - G.tu : apart(t.way.u, mod(G.tu));
  if (G.dim >= 3 && Math.abs(d) > 5) { flip(); d = apart(t.way.u, mod(G.tu)); }
  G.tu += clamp(d, -.12, .12);                      // about as fast as a thumb
  if (t.way.w !== G.w && seconds < .4) slice();
}
