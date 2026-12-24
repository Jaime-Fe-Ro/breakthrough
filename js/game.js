/* The rules: movement, jumps, hits, filling the square, and moving through the sections. Never touches
   the page; sound, screens and vibration react to the events it sends. */
import { clamp, lerp, smooth, wrap } from "./util.js";
import { DEMO, END, EYE, FULL, HOVER, MAX_LIVES, REACH, SEE, SHIP_R, STEER, TAKEOFF, THICK, VIEW, WALLS, climbAt, curl, curlAt, lightsFrom, speedAt, tallFrom } from "./config.js";
import { fly, handling, leap } from "./flight.js";
import { sectionAt } from "./sections/index.js";
import { roomAt } from "./shapes.js";
import { cheating, dev, settings } from "./settings.js";

/* Events: start, pause, resume, over(result), hit, blocked, pass(close), light(full), tab, jump(last), land, failed, section(section), lives. */
const listeners = {};
export const on = (name, fn) => { (listeners[name] ??= []).push(fn); };
const emit = (name, data) => { for (const fn of listeners[name] ?? []) fn(data); };

/* What a run starts from, at any minute. */
function fresh(minute) {
  const flying = minute > TAKEOFF, y = flying ? 0 : -1;
  return {
    minute, dist: 0,                   // where in the course, and metres travelled
    section: sectionAt(minute),
    x: 0, y, tx: 0, ty: y, vx: 0,      // ship, where it is heading, sideways speed
    a: 0, tilt: 0,                     // angle round the tunnel from the road, and how the ship is turned
    high: 0, tall: tallFrom(0, minute),// highest angle climbed to, and how much of a cube it is, 0 to 1
    air: false, airTime: 0, fall: 0,   // in a jump, for how long, and how hard it falls
    fx: 0, fy: 0, ride: 0,             // speed in the air, and how far up a ramp it is
    flying, lift: flying ? 1 : 0,      // took off for good, and how far the view has let go of the wall
    things: [], nextZ: 48, lastZ: 0,   // what is ahead, and where the next lot goes
    filling: null, placed: 0, gap: 0,  // section being placed, how many lots of it so far, last way through
    tab: minute >= WALLS,              // has taken the acid tab
    lights: lightsFrom(minute), fill: lightsFrom(minute)/FULL,   // caught, and how full the square looks
    lives: MAX_LIVES, safe: 0,         // seconds of safety left after a hit
    slow: 1, hit: 0, shake: 0, fade: 0, dieT: 0, roll: 0, failed: false,
    moved: 0, close: 0, hint: false,
  };
}
export const G = {
  mode: "home",                        // home | play | dying | paused | over
  cheat: false,                        // dev tools changed this run
  clock: 0, camX: 0, camY: 0, bendX: 0, bendY: 0, keyX: 0, keyY: 0,
  ...fresh(0),
};

export const isLive = () => G.mode === "play" || G.mode === "dying";
const isDemo = () => G.mode === "home" || G.mode === "over";   // flies itself behind the menus
/* The square is not full and takeoff is close. */
export const isUrgent = () => G.lights < FULL && !G.flying && G.minute > TAKEOFF - .7;

/* ---------- Runs ---------- */
export function startRun(minute) { Object.assign(G, fresh(minute), { mode: "play", cheat: false }); spawn(); emit("start"); }
export function pauseRun() { if (G.mode === "play") { G.mode = "paused"; emit("pause"); } }
export function resumeRun() { if (G.mode === "paused") { G.mode = "play"; G.slow = .2; emit("resume"); } }
export function startDemo() { Object.assign(G, fresh(DEMO[0])); spawn(); }
export function endRun() {
  const { minute, close, lights, cheat, section, failed } = G;
  G.mode = "over";
  startDemo();
  emit("over", { minute: Math.min(minute, END), finished: minute >= END, failed, close, lights, cheat, section });
}

/* Dev tools: carry on from another minute. */
export function jump(minute) {
  const { lives, moved, close, lights, section } = G, to = clamp(minute, 0, END);
  Object.assign(G, fresh(to), { lives, moved, close, lights: Math.max(lights, lightsFrom(to)), cheat: true, fade: 1, safe: .8 });
  spawn();
  if (G.section !== section) emit("section", { ...G.section, jumped: true });
}

/* ---------- What comes next ---------- */
/* The minute at which something this far away will arrive. The road goes on until the tab is taken. */
function arrival(z) {
  const m = G.minute + (z - G.dist)/speedAt(G.minute)/60;
  if (!G.tab) return Math.min(m, WALLS - 1e-6);
  return G.things.some(t => t.last) ? Math.max(m, TAKEOFF) : m;
}
function spawn() {
  if (dev.clear && G.mode === "play") { G.things = []; G.lastZ = G.dist; G.nextZ = G.dist + 40; return; }
  while (G.nextZ < G.dist + SEE) {
    const z = G.nextZ, m = arrival(z), section = sectionAt(m);
    if (!section.fill) return;
    if (section !== G.filling) { G.filling = section; G.placed = 0; }
    const { things, wait } = section.fill(z, m, G);
    G.things.push(...things);
    G.placed++; G.lastZ = z; G.nextZ = z + wait*speedAt(m);
  }
}

/* ---------- Steering ---------- */
/* dx, dy in screen widths, y down. Turned with the camera, so right is always right. */
export function steer(dx, dy) {
  const k = STEER*settings.sens*(G.air ? handling(G.fall) : 1), c = Math.cos(G.roll), s = Math.sin(G.roll), x = dx*k, y = -dy*k;
  [G.tx, G.ty] = keepIn(G.tx + c*x - s*y, G.ty + s*x + c*y, Math.atan2(G.tx, -G.ty));
  G.moved += Math.hypot(x, y);
}
/* How far out the ship can be. On the wall it sits on its base, so it moves in as it grows taller. */
const outer = () => G.flying ? REACH : 1 - HOVER - SHIP_R*G.tall - G.ride;
/* The nearest place the ship is allowed to be: on the wall as high as it can climb, or anywhere in the air.
   was is the angle it is coming from, so it cannot skip across the part of the ceiling that is still closed. */
function keepIn(x, y, was) {
  const far = outer(), r = Math.hypot(x, y), climb = climbAt(G.minute);
  let a = Math.atan2(x, -y);
  if (G.air || G.flying) return r > far ? [x*far/r, y*far/r, a] : [x, y, a];
  if (climb < Math.PI) { const limit = Math.max(climb, Math.abs(was)); a = clamp(was + wrap(a - was), -limit, limit); }   // a jump may land higher
  return [Math.sin(a)*far, -Math.cos(a)*far, a];
}
function autopilot(dt, next, ahead) {
  const demo = isDemo(), speed = speedAt(G.minute);
  if (!next || G.air && !G.flying || ahead > speed*(demo ? 1 : .7)) return;
  const k = 1 - Math.exp(-dt*(demo ? 5 : 9*Math.max(1, dev.speed))), { way } = next;
  if (way.a === undefined) { G.tx += (way.x - G.tx)*k; G.ty += (way.y - G.ty)*k; }
  else {
    const now = Math.atan2(G.tx, -G.ty), turn = climbAt(G.minute) < Math.PI ? way.a - now : wrap(way.a - now), a = now + turn*k;
    G.tx = Math.sin(a)*2; G.ty = -Math.cos(a)*2;
  }
}

/* ---------- One tick ---------- */
export function step(dt) {
  G.clock += dt;
  G.fade = Math.min(1, G.fade + dt*2.2);
  if (G.mode === "dying" && (G.dieT += dt) > 1.1) return endRun();

  const playing = G.mode === "play", demo = isDemo(), empty = dev.clear && playing;
  if (playing && cheating()) G.cheat = true;
  const next = G.things.find(t => t.way && !t.gone && t.z + depth(t) > G.dist);

  /* Speed. Drops after a hit, and recovers. */
  const want = G.mode === "dying" ? 0 : 1;
  G.slow += (want - G.slow)*(1 - Math.exp(-dt*(want < G.slow ? 9 : 2.6)));
  const pace = dt*G.slow*(demo ? .7 : dev.speed), before = G.minute;
  G.dist += speedAt(G.minute)*pace;
  G.minute += pace/60;
  /* The clock waits for the tab, and for the ring of ramps. */
  if (empty) { G.tab ||= G.minute >= WALLS; if (G.minute >= TAKEOFF && !G.flying) takeOff(); }
  if (!G.tab && before < WALLS) G.minute = Math.min(G.minute, WALLS - 1e-6);
  if (!G.flying && before < TAKEOFF) G.minute = Math.min(G.minute, TAKEOFF - 1e-6);
  if (demo && G.minute > DEMO[1]) startDemo();
  if (playing && G.minute >= END) return endRun();

  if (demo || playing && dev.auto) autopilot(dt, next, next ? next.z - G.dist : 0);
  if (playing && (G.keyX || G.keyY)) steer(G.keyX*dt*.95, G.keyY*dt*.95);
  rideRamps(playing);
  moveShip(dt, pace, playing);
  moveCamera(dt);
  meet(dt, playing);
  const behind = G.dist - EYE/VIEW;
  G.things = G.things.filter(t => t.z > behind && t.gone < 1.75);
  spawn();

  const section = sectionAt(G.minute);
  if (section !== G.section && G.mode !== "dying") {
    G.section = section;
    if (playing) { emit("section", section); addLife(); }   // each new section gives a life back
  }
  G.hint = playing && !dev.auto && G.moved < .3;
}

function moveShip(dt, pace, playing) {
  const before = G.x, ease = rate => 1 - Math.exp(-dt*rate);
  if (G.air) { fly(G, G.fall, pace); G.airTime += pace; }
  const landed = G.air && !G.flying && G.airTime > .15 && Math.hypot(G.tx, G.ty) >= outer();
  if (landed) { G.air = false; if (playing) emit("land"); }
  [G.tx, G.ty] = keepIn(G.tx, G.ty, G.a);
  [G.x, G.y, G.a] = keepIn(G.x + (G.tx - G.x)*ease(26), G.y + (G.ty - G.y)*ease(26), G.a);
  G.vx += ((G.x - before)/Math.max(dt, .001) - G.vx)*ease(8);
  /* On the wall its base faces the wall. In a jump it turns to land that way. Flying, it settles to a quarter-turn. */
  const level = G.flying ? Math.round(G.tilt/(Math.PI/2))*Math.PI/2 : G.a;
  G.tilt = wrap(G.tilt + wrap(level - G.tilt)*ease(G.flying ? 1.5 : G.air ? 3 : 24));
  if (!G.air && !G.flying) G.high = Math.max(G.high, Math.abs(G.a));
  G.lift += ((G.air || G.flying ? 1 : 0) - G.lift)*ease(G.air || G.flying ? 3 : 5);
  G.tall += (tallFrom(G.high, G.minute) - G.tall)*ease(3);
  G.fill += (Math.min(1, G.lights/FULL) - G.fill)*ease(6);
  G.safe = Math.max(0, G.safe - dt);
  G.hit *= Math.exp(-dt*3.2); G.shake *= Math.exp(-dt*5);
}

/* On the wall the camera hangs back towards the middle, to look down on the ship. In the air it follows. */
function moveCamera(dt) {
  const k = 1 - Math.exp(-dt*9), { calm } = settings;
  const drop = G.mode === "home" ? .45 : 0;   // the title screen looks from lower, so the square clears the words
  const [x, y] = curl(G.x, G.y, curlAt(G.minute));
  G.camX += (x*lerp(.35, .6, G.lift) - G.camX)*k; G.camY += (y*lerp(-.25, .6, G.lift) - drop - G.camY)*k;
  G.roll = calm ? 0 : clamp(G.vx*.035, -.12, .12);
  const bend = smooth(20, 160, G.dist)*(calm ? .4 : 1);
  G.bendX = bend*.0062*Math.sin(G.dist*.012); G.bendY = bend*.0046*Math.sin(G.dist*.0087 + 1.3);
}

/* ---------- Ramps ---------- */
/* Lifts the ship as it drives up a ramp, and lets go at the end. */
function rideRamps(playing) {
  G.ride = 0;
  if (G.air || G.flying) return;
  for (const t of G.things) {
    const along = G.dist - t.z;
    if (t.kind !== "ramp" || t.state || along < -t.l) continue;
    const over = t.last || Math.abs(wrap(t.a - G.a)) < t.w + SHIP_R*.7;
    if (along < t.l) { if (over) G.ride = t.h*(along + t.l)/(2*t.l); continue; }
    t.state = 2;
    if (!over || G.air) continue;
    if (t.last) takeOff(playing); else { throwUp(t.fall); if (playing) emit("jump", false); }
  }
}
function throwUp(fall) { leap(G, G.a, fall); Object.assign(G, { air: true, airTime: 0, fall }); }
/* The last ramp. The square has to be full by now. */
function takeOff(playing) {
  if (playing && G.lights < FULL && !dev.safe) { G.failed = true; G.mode = "dying"; emit("failed"); return; }
  throwUp(0);
  G.flying = true; G.minute = Math.max(G.minute, TAKEOFF);
  if (playing) emit("jump", true);
}

/* ---------- Meeting things ---------- */
/* How far behind its z a thing can still be touched. */
const depth = t => t.kind === "block" ? t.l + .15 : t.kind === "ramp" ? t.l : t.kind === "barrier" ? THICK : 0;
/* Room between the ship and a thing. Below zero is a hit, with a little forgiveness. */
function roomFrom(t) {
  if (t.kind === "barrier") return roomAt(t.shape, G.x, G.y, SHIP_R*.8);
  const r = Math.hypot(G.x, G.y), over = 1 - t.h - (r + SHIP_R*G.tall*.8);
  return Math.max(over, Math.abs(wrap(t.a - Math.atan2(G.x, -G.y)))*r - t.w - SHIP_R*.75);
}
/* state: 0 ahead, 1 passing the ship, 2 behind. gone > 0 once smashed or caught. */
function meet(dt, playing) {
  for (const t of G.things) {
    if (t.gone) { t.gone += dt*4; continue; }
    const ahead = t.z - G.dist;
    if (t.state === 2 || t.kind === "ramp" || ahead > (t.kind === "block" ? depth(t) : 0)) continue;
    if (t.kind === "light" || t.kind === "tab") { t.state = 2; touch(t, playing); continue; }
    t.state = 1;
    const room = roomFrom(t);
    t.close ||= room < .07;
    if (room < 0 && G.safe <= 0 && playing) strike(t);
    else if (ahead < -depth(t)) {
      t.state = 2;
      const close = t.close && G.safe <= 0;
      if (playing && close) G.close++;
      if (playing && (close || t.way)) emit("pass", close);
    }
  }
}
function touch(t, playing) {
  if (Math.hypot(t.x - G.x, t.y - G.y) > (t.kind === "tab" ? .28 : .24)) return;
  t.gone = 1;
  if (t.kind === "tab") { G.tab = true; if (playing) emit("tab"); }
  else if (G.lights < FULL) { G.lights++; if (playing) emit("light", G.lights === FULL); }
}
function strike(t) {
  t.gone = 1;
  if (dev.safe) { G.safe = .4; G.hit = .6; emit("blocked"); return; }
  G.lives--; G.safe = 1.5; G.hit = 1; G.shake = settings.calm ? 0 : 1; G.slow = .3;
  if (G.lives <= 0) G.mode = "dying";
  emit("hit"); emit("lives");
}
function addLife() { if (G.lives < MAX_LIVES) { G.lives++; emit("lives"); } }
