/* The rules: movement, barriers, hits and stages. Never touches the page;
   sound, screens and vibration react to the events it sends. */
import { clamp, pick, rand, smooth } from "./util.js";
import { BREAK, MAX_LIVES, REACH, SHIP_R, SHIP_Z, STEER, THICK, WORLDS, hyperAt, intervalAt, levelAt, speedAt, tripAt, worldAt } from "./config.js";
import { SEALED, SPOTS, barrierSD, makeShape, sealed, shapeSD, wideHole } from "./shapes.js";
import { cheating, dev, settings } from "./settings.js";

/* Events: start, pause, resume, over(result), hit, blocked, pass(close), phase(p), tap, world(world), lives. */
const listeners = {};
export const on = (name, fn) => { (listeners[name] ??= []).push(fn); };
const emit = (name, data) => { for (const fn of listeners[name] ?? []) fn(data); };

/* What a run starts from. */
const fresh = () => ({
  dist: 0, start: 0,                 // metres travelled, and where the run began
  x: 0, y: 0, tx: 0, ty: 0, vx: 0,   // ship, where it is heading, sideways speed
  phase: 0, w: 0,                    // chosen slice, and the ship's eased position in the 4th dimension
  lives: MAX_LIVES, safe: 0,         // seconds of safety left after a hit
  slow: 1, hit: 0, shake: 0, fade: 0, dieT: 0, roll: 0,
  barriers: [], nextZ: 0, hyperMade: 0,
  taps: 0, moved: 0, close: 0, world: 0, hint: "",
});
export const G = {
  mode: "home",                      // home | play | dying | paused | over
  cheat: false,                      // dev tools changed this run
  time: 0, clock: 0,                 // visual time (slower when calm), real time
  camX: 0, camY: 0, bendX: 0, bendY: 0, keyX: 0, keyY: 0,
  ...fresh(),
};

export const isLive = () => G.mode === "play" || G.mode === "dying";
const isDemo = () => G.mode === "home" || G.mode === "over";   // flies itself behind the menus

/* ---------- Runs ---------- */
export function reset(at) {
  Object.assign(G, fresh(), { dist: at, start: at, world: worldAt(at), nextZ: at + (at === BREAK[1] ? 48 : 40) });
}
export function startRun(at) { reset(at); G.mode = "play"; G.cheat = false; spawn(); emit("start"); }
export function pauseRun() { if (G.mode === "play") { G.mode = "paused"; emit("pause"); } }
export function resumeRun() { if (G.mode === "paused") { G.mode = "play"; G.slow = .2; emit("resume"); } }
export function endRun() {
  const result = { depth: Math.floor(G.dist), close: G.close, cheat: G.cheat };
  G.mode = "over";
  reset(Math.min(result.depth, 1500));
  emit("over", result);
}
export function startDemo(at) { reset(at); G.fade = 1; spawn(); }

/* Dev tools: carry on from another depth. */
export function jump(d) {
  const before = G.world, dist = clamp(d, 0, 4000);
  Object.assign(G, { dist, barriers: [], nextZ: dist + 40, hyperMade: 0, taps: 0, cheat: true, safe: .8, slow: 1, world: worldAt(dist) });
  if (dist < BREAK[1] - 40) G.phase = 0;
  spawn();
  if (G.world !== before) emit("world", { ...WORLDS[G.world], jumped: true });
}

/* ---------- Barriers ---------- */
function makeBarrier(z) {
  const level = levelAt(z);
  const b = { z, A: makeShape(level), B: null, spin: 0, gone: 0, state: 0, near: 9 };
  if (z <= BREAK[1]) {
    if (z > 330 && Math.random() < level*.75) b.spin = rand(.03, .03 + .07*level)*pick([-1, 1]);
  } else {
    const n = G.hyperMade++;
    b.B = makeShape(level);
    /* The first two teach phasing: one slice sealed, a wide hole in the other. */
    const shut = n === 0 ? 0 : n === 1 ? 1 : Math.random() < .55 ? pick([0, 1]) : -1;
    if (n < 2) { b.A = wideHole(); b.B = { ...b.A }; }
    if (shut === 0) b.A = sealed();
    if (shut === 1) b.B = sealed();
    if (n > 3 && Math.random() < .3 + level*.4) b.spin = rand(.03, .05 + .06*level)*pick([-1, 1]);
  }
  if (settings.calm) b.spin *= .4;
  return b;
}
function spawn() {
  if (dev.clear && G.mode === "play") { G.barriers = []; G.nextZ = G.dist + 40; return; }
  while (G.nextZ < G.dist + 75) {
    let z = G.nextZ;
    if (z > BREAK[0] + 20 && z < BREAK[1] + 30) z = BREAK[1] + 30;
    G.barriers.push(makeBarrier(z));
    G.nextZ = z + speedAt(z)*intervalAt(z)*rand(.92, 1.12);
  }
}

/* ---------- Steering ---------- */
/* dx, dy in screen widths, y down. Turned with the camera, so right is always right. */
export function steer(dx, dy) {
  const c = Math.cos(G.roll), s = Math.sin(G.roll), x = dx*STEER*settings.sens, y = -dy*STEER*settings.sens;
  G.tx += c*x - s*y; G.ty += s*x + c*y; G.moved += Math.hypot(x, y);
}
function setPhase(p) { if (p !== G.phase) { G.phase = p; emit("phase", p); } }
export function tap() {
  if (G.mode !== "play" || G.dist < BREAK[1] - 40) return;
  G.taps++; setPhase(1 - G.phase); emit("tap");
}

/* The nearest safe spot and slice for a barrier. */
function safeSpot(b) {
  let least = 1e9, out = null;
  for (const phase of b.B ? [0, 1] : [G.phase]) {
    const s = phase && b.B ? b.B : b.A;
    for (const [x, y] of SPOTS) {
      const sd = shapeSD(s, x, y);
      if (sd < SHIP_R + .04) continue;
      const cost = Math.hypot(x - G.x, y - G.y) + (phase !== G.phase ? .5 : 0) - Math.min(sd, .25)*2;
      if (cost < least) { least = cost; out = { x, y, phase }; }
    }
  }
  return out;
}
function autopilot(dt, next, ahead) {
  const hurry = Math.max(1, dev.speed);
  const [from, phaseFrom, rate] = isDemo() ? [16, 9, 4] : [speedAt(G.dist)*.7, 4*hurry, 9*hurry];
  const spot = next && ahead < from && safeSpot(next);
  if (!spot) return;
  const k = 1 - Math.exp(-dt*rate);
  G.tx += (spot.x - G.tx)*k; G.ty += (spot.y - G.ty)*k;
  if (next.B && ahead < phaseFrom) setPhase(spot.phase);
}

/* ---------- One tick ---------- */
export function step(dt) {
  G.clock += dt;
  G.time += dt*(settings.calm ? .35 : 1);
  G.fade = Math.min(1, G.fade + dt*2.2);
  if (G.mode === "dying" && (G.dieT += dt) > 1.1) return endRun();

  const playing = G.mode === "play", demo = isDemo();
  if (playing && cheating()) G.cheat = true;
  const next = G.barriers.find(b => b.state < 2 && !b.gone);
  const ahead = next ? next.z - G.dist - SHIP_Z : 99;
  const shut = next?.B && (G.phase ? next.B : next.A).type === SEALED;

  /* Speed. Slows for the first few sealed barriers, and recovers after a hit. */
  const learning = playing && shut && !dev.auto && G.taps < 3 && ahead < 15;
  const want = G.mode === "dying" ? 0 : learning ? .3 : 1;
  G.slow += (want - G.slow)*(1 - Math.exp(-dt*(want < G.slow ? 9 : 2.6)));
  G.dist += (demo ? 11 : speedAt(G.dist)*dev.speed)*G.slow*dt;
  if (demo && G.dist > 1750) reset(300);

  if (demo || playing && dev.auto) autopilot(dt, next, ahead);
  if (playing && (G.keyX || G.keyY)) steer(G.keyX*dt*.95, G.keyY*dt*.95);
  moveShip(dt);
  moveCamera(dt);
  collide(dt, playing);
  while (G.barriers.length && G.barriers[0].z < G.dist) G.barriers.shift();
  spawn();

  if (playing) enterWorlds();
  G.hint = G.mode !== "play" ? ""
    : G.moved < .5 && G.dist - G.start < 60 ? "steer"
    : shut && G.taps < 3 && ahead < 26 ? "phase" : "";
}

function moveShip(dt) {
  const m = Math.hypot(G.tx, G.ty);
  if (m > REACH) { G.tx *= REACH/m; G.ty *= REACH/m; }
  const k = 1 - Math.exp(-dt*26), before = G.x;
  G.x += (G.tx - G.x)*k; G.y += (G.ty - G.y)*k;
  G.vx += ((G.x - before)/Math.max(dt, .001) - G.vx)*(1 - Math.exp(-dt*8));
  G.w += clamp(G.phase - G.w, -dt/.15, dt/.15);
  G.safe = Math.max(0, G.safe - dt);
  G.hit *= Math.exp(-dt*3.2); G.shake *= Math.exp(-dt*5);
}

function moveCamera(dt) {
  const k = 1 - Math.exp(-dt*9), trip = tripAt(G.dist), hyper = hyperAt(G.dist), { calm } = settings;
  G.camX += (G.x*.6 - G.camX)*k; G.camY += (G.y*.6 - G.camY)*k;
  const sway = calm ? 0 : trip*.35*Math.sin(G.dist*.011) + hyper*.5*Math.sin(G.dist*.0073);
  G.roll = sway*smooth(0, 1, trip) + (calm ? 0 : clamp(G.vx*.035, -.12, .12));
  const bend = (1 - hyper)*smooth(20, 160, G.dist)*(calm ? .4 : 1);
  G.bendX = bend*.0062*Math.sin(G.dist*.012); G.bendY = bend*.0046*Math.sin(G.dist*.0087 + 1.3);
}

/* Barrier state: 0 ahead, 1 passing the ship, 2 behind. gone > 0 once smashed. */
function collide(dt, playing) {
  for (const b of G.barriers) {
    if (b.gone) { b.gone += dt*4; continue; }
    const rel = b.z - G.dist - SHIP_Z;
    if (rel >= 0 || b.state === 2) continue;
    b.state = 1;
    const sd = barrierSD(b, G.x, G.y, G.w);
    b.near = Math.min(b.near, sd);
    if (sd < SHIP_R*.8 && G.safe <= 0 && G.mode === "play") strike(b);
    else if (rel < -THICK) {
      b.state = 2;
      if (!playing) continue;
      const close = b.near < SHIP_R + .07 && G.safe <= 0;
      if (close) G.close++;
      emit("pass", close);
    }
  }
}
function strike(b) {
  b.gone = 1;
  if (dev.safe) { G.safe = .4; G.hit = .6; emit("blocked"); return; }
  G.lives--; G.safe = 1.5; G.hit = 1; G.shake = settings.calm ? 0 : 1; G.slow = .3;
  if (G.lives <= 0) G.mode = "dying";
  emit("hit"); emit("lives");
}
function enterWorlds() {
  const world = WORLDS[G.world + 1];
  if (!world || G.dist < world.at) return;
  G.world++; emit("world", world);
  if (G.lives < MAX_LIVES) { G.lives++; emit("lives"); }   // each new stage gives a life back
}
