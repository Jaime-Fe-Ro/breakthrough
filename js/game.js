/* The rules: movement, barriers, hits and stages. Never touches the page;
   sound, screens and vibration react to the events it sends. */
import { clamp, pick, rand, smooth } from "./util.js";
import { BREAK, DEEPEST, DEMO, FOLD, MAX_LIVES, REACH, SHIP_R, SHIP_Z, STEER, THICK, TURN, WORLDS, hyperAt, intervalAt, levelAt, reachAt, riseAt, speedAt, worldAt } from "./config.js";
import { alignment, direction, findSolid, isClear, makePlain } from "./shapes.js";
import { makePlan } from "./trip.js";
import { cheating, dev, settings } from "./settings.js";

/* Events: start, pause, resume, over(result), hit, blocked, pass(close), align, world(world), lives. */
const listeners = {};
export const on = (name, fn) => { (listeners[name] ??= []).push(fn); };
const emit = (name, data) => { for (const fn of listeners[name] ?? []) fn(data); };

/* What a run starts from. */
const fresh = () => ({
  dist: 0, start: 0,                 // metres travelled, and where the run began
  x: 0, y: 0, tx: 0, ty: 0, vx: 0,   // ship, where it is heading, sideways speed
  tu: 0, tv: 0, u: 0, v: 0,          // left thumb, 0 to 1 from the centre, and where the turn has got to
  turnSpeed: 0, n: [0, 0, 1],        // how fast it is turning, and the direction barriers are sliced in
  lastTurn: null,                    // the direction that suits the newest barrier
  heat: 0,                           // how well the next barrier is turned, 0 to 1
  lives: MAX_LIVES, safe: 0,         // seconds of safety left after a hit
  slow: 1, hit: 0, shake: 0, fade: 0, dieT: 0, roll: 0,
  barriers: [], nextZ: 0, making: null, solids: 0, plan: makePlan(),
  turned: 0, moved: 0, close: 0, world: 0, hint: "",
});
export const G = {
  mode: "home",                      // home | play | dying | paused | over
  cheat: false,                      // dev tools changed this run
  time: 0, clock: 0,                 // visual time (slower when calm), real time
  camX: 0, camY: 0, bendX: 0, bendY: 0, keyX: 0, keyY: 0, keyU: 0, keyV: 0,
  ...fresh(),
};

export const isLive = () => G.mode === "play" || G.mode === "dying";
const isDemo = () => G.mode === "home" || G.mode === "over";   // flies itself behind the menus

/* ---------- Runs ---------- */
export function reset(at) {
  Object.assign(G, fresh(), { dist: at, start: at, world: worldAt(at), nextZ: at + (at === BREAK[1] ? 48 : 40) });
}
export function startRun(at) { reset(at); G.mode = "play"; G.cheat = false; spawn(true); emit("start"); }
export function pauseRun() { if (G.mode === "play") { G.mode = "paused"; emit("pause"); } }
export function resumeRun() { if (G.mode === "paused") { G.mode = "play"; G.slow = .2; emit("resume"); } }
export function endRun() {
  const result = { depth: Math.floor(G.dist), close: G.close, cheat: G.cheat };
  G.mode = "over";
  reset(Math.min(result.depth, DEMO[1] - 250));
  emit("over", result);
}
export function startDemo() { reset(DEMO[0]); G.fade = 1; spawn(true); }

/* Dev tools: carry on from another depth. */
export function jump(d) {
  const before = G.world, dist = clamp(d, 0, DEEPEST);
  Object.assign(G, { dist, barriers: [], nextZ: dist + 40, making: null, cheat: true, safe: .8, slow: 1, world: worldAt(dist) });
  spawn(true);
  if (G.world !== before) emit("world", { ...WORLDS[G.world], jumped: true });
}

/* ---------- Barriers ---------- */
/* Finds the next barrier a little at a time, as working out a 4D one takes a while. */
function* barrierMaker(z) {
  const level = levelAt(z);
  if (z < FOLD) return makePlain(level);
  /* The first few are easy and always need a turn. After that, most do. */
  const n = G.solids++, closed = n < 4 || Math.random() < .75;
  return yield* findSolid(n < 3 ? .05 : level, reachAt(z), G.lastTurn, closed);
}
function spawn(now = false) {
  if (dev.clear && G.mode === "play") { G.barriers = []; G.making = null; G.nextZ = G.dist + 40; return; }
  while (G.nextZ < G.dist + 92) {
    if (G.nextZ > BREAK[0] + 20 && G.nextZ < BREAK[1] + 30) G.nextZ = BREAK[1] + 30;
    const z = G.nextZ, level = levelAt(z);
    G.making ??= barrierMaker(z);
    let made;
    do made = G.making.next(); while (now && !made.done);
    if (!made.done) return;
    const spins = z > 700 && Math.random() < level*.6;
    G.barriers.push({ ...made.value, z, gone: 0, state: 0, close: false, aligned: false,
      spin: spins ? rand(.03, .03 + .07*level)*pick([-1, 1])*(settings.calm ? .4 : 1) : 0 });
    G.lastTurn = made.value.best.n;
    G.making = null;
    G.nextZ = z + speedAt(z)*intervalAt(z)*rand(.92, 1.12);
  }
}

/* ---------- Steering ---------- */
/* dx, dy in screen widths, y down. Turned with the camera, so right is always right. */
export function steer(dx, dy) {
  const c = Math.cos(G.roll), s = Math.sin(G.roll), x = dx*STEER*settings.sens, y = -dy*STEER*settings.sens;
  G.tx += c*x - s*y; G.ty += s*x + c*y; G.moved += Math.hypot(x, y);
}
/* The left thumb: turns through the 4th dimension. Stays where it is left. */
export function turn(dx, dy) {
  const c = Math.cos(G.roll), s = Math.sin(G.roll), x = dx*TURN*settings.sens, y = -dy*TURN*settings.sens;
  G.tu += c*x - s*y; G.tv += s*x + c*y;
  if (reachAt(G.dist) > .05) G.turned += Math.hypot(x, y);
}
/* Where the thumb should be for a barrier. */
export function thumbFor(b) {
  const [x, y, z] = b.best.n, side = Math.hypot(x, y), reach = reachAt(G.dist);
  const r = reach > .01 ? Math.min(1, Math.acos(clamp(z, -1, 1))/(Math.PI*reach)) : 0;
  if (side > 1e-3) return [x/side*r, y/side*r];
  const m = Math.hypot(G.tu, G.tv);          // straight up or down: any direction will do
  return m > 1e-3 ? [G.tu/m*r, G.tv/m*r] : [r, 0];
}
function autopilot(dt, next, ahead) {
  const hurry = Math.max(1, dev.speed), [from, rate] = isDemo() ? [16, 4] : [speedAt(G.dist)*.7, 9*hurry];
  if (!next || ahead > from) return;
  const k = 1 - Math.exp(-dt*rate), [u, v] = thumbFor(next);
  G.tx += (next.best.x - G.tx)*k; G.ty += (next.best.y - G.ty)*k;
  G.tu += (u - G.tu)*k; G.tv += (v - G.tv)*k;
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
  const lost = playing && !dev.auto && next?.needsTurn && G.turned < 1;   // has not found the left thumb yet

  /* Speed. Slows until the left thumb is found, and recovers after a hit. */
  const learning = lost && ahead < 15;
  const want = G.mode === "dying" ? 0 : learning ? .3 : 1;
  G.slow += (want - G.slow)*(1 - Math.exp(-dt*(want < G.slow ? 9 : 2.6)));
  G.dist += (demo ? 11 : speedAt(G.dist)*dev.speed)*G.slow*dt;
  if (demo && G.dist > DEMO[1]) reset(DEMO[0]);

  if (demo || playing && dev.auto) autopilot(dt, next, ahead);
  if (playing && (G.keyX || G.keyY)) steer(G.keyX*dt*.95, G.keyY*dt*.95);
  if (playing && (G.keyU || G.keyV)) turn(G.keyU*dt*.6, G.keyV*dt*.6);
  moveShip(dt);
  moveCamera(dt);
  collide(dt, playing);
  while (G.barriers.length && G.barriers[0].z < G.dist) G.barriers.shift();
  spawn();

  if (playing) enterWorlds();
  G.heat = next ? alignment(next, G.n) : 0;
  if (playing && next?.needsTurn && !next.aligned && G.heat > .95) { next.aligned = true; emit("align"); }
  G.hint = G.mode !== "play" || dev.auto ? "" : G.moved < .5 && G.dist - G.start < 90 ? "steer" : lost ? "turn" : "";
}

function moveShip(dt) {
  const m = Math.hypot(G.tx, G.ty);
  if (m > REACH) { G.tx *= REACH/m; G.ty *= REACH/m; }
  const k = 1 - Math.exp(-dt*26), before = G.x;
  G.x += (G.tx - G.x)*k; G.y += (G.ty - G.y)*k;
  G.vx += ((G.x - before)/Math.max(dt, .001) - G.vx)*(1 - Math.exp(-dt*8));
  const t = Math.hypot(G.tu, G.tv), j = 1 - Math.exp(-dt*20), u = G.u, v = G.v;
  if (t > 1) { G.tu /= t; G.tv /= t; }
  G.u += (G.tu - G.u)*j; G.v += (G.tv - G.v)*j;
  G.turnSpeed += (Math.hypot(G.u - u, G.v - v)/Math.max(dt, .001) - G.turnSpeed)*(1 - Math.exp(-dt*8));
  G.n = direction(G.u, G.v, reachAt(G.dist));
  G.safe = Math.max(0, G.safe - dt);
  G.hit *= Math.exp(-dt*3.2); G.shake *= Math.exp(-dt*5);
}

function moveCamera(dt) {
  const k = 1 - Math.exp(-dt*9), rise = riseAt(G.dist), hyper = hyperAt(G.dist), { calm } = settings;
  G.camX += (G.x*.6 - G.camX)*k; G.camY += (G.y*.6 - G.camY)*k;
  const sway = calm ? 0 : rise*rise*.35*Math.sin(G.dist*.011) + hyper*.5*Math.sin(G.dist*.0073);
  G.roll = sway + (calm ? 0 : clamp(G.vx*.035, -.12, .12));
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
    b.close ||= !isClear(b, G.x, G.y, G.n, SHIP_R + .07);
    if (G.safe <= 0 && G.mode === "play" && !isClear(b, G.x, G.y, G.n, SHIP_R*.8)) strike(b);
    else if (rel < -THICK) {
      b.state = 2;
      if (!playing) continue;
      const close = b.close && G.safe <= 0;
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
