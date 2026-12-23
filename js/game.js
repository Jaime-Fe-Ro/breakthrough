/* The rules: movement, hits, the key and the door, and moving through the sections. Never touches the
   page; sound, screens and vibration react to the events it sends. */
import { clamp, lerp, smooth, wrap } from "./util.js";
import { DEMO, DOOR, EYE, HOVER, LIGHTS_PER_LIFE, MAX_LIVES, REACH, SEE, SHIP_R, STEER, THICK, VIEW, climbAt, liftAt, speedAt, tallFrom } from "./config.js";
import { END, sectionAt } from "./sections/index.js";
import { roomAt } from "./shapes.js";
import { cheating, dev, settings } from "./settings.js";

/* Events: start, pause, resume, over(result), hit, blocked, pass(close), light, key, door, section(section), lives. */
const listeners = {};
export const on = (name, fn) => { (listeners[name] ??= []).push(fn); };
const emit = (name, data) => { for (const fn of listeners[name] ?? []) fn(data); };

/* What a run starts from, at any minute. */
const fresh = minute => ({
  minute, dist: 0,                   // where in the course, and metres travelled
  section: sectionAt(minute),
  x: 0, y: -1, tx: 0, ty: -1, vx: 0, // ship, where it is heading, sideways speed
  a: 0, tilt: 0,                     // angle round the tunnel from the road, and how the ship is turned
  high: 0, tall: tallFrom(0, minute),// highest angle climbed to, and how much of a cube it is, 0 to 1
  things: [], nextZ: 48, lastZ: 0,   // what is ahead, and where the next lot goes
  filling: null, placed: 0, gap: 0,  // section being placed, how many lots of it so far, last way through
  key: false, through: minute >= DOOR,   // has the key, and has passed the door
  lives: MAX_LIVES, safe: 0,         // seconds of safety left after a hit
  slow: 1, hit: 0, shake: 0, fade: 0, dieT: 0, roll: 0,
  moved: 0, close: 0, lights: 0, hint: false,
});
export const G = {
  mode: "home",                      // home | play | dying | paused | over
  cheat: false,                      // dev tools changed this run
  clock: 0, camX: 0, camY: 0, bendX: 0, bendY: 0, keyX: 0, keyY: 0,
  ...fresh(0),
};

export const isLive = () => G.mode === "play" || G.mode === "dying";
const isDemo = () => G.mode === "home" || G.mode === "over";   // flies itself behind the menus

/* ---------- Runs ---------- */
export function startRun(minute) { Object.assign(G, fresh(minute), { mode: "play", cheat: false }); spawn(); emit("start"); }
export function pauseRun() { if (G.mode === "play") { G.mode = "paused"; emit("pause"); } }
export function resumeRun() { if (G.mode === "paused") { G.mode = "play"; G.slow = .2; emit("resume"); } }
export function startDemo() { Object.assign(G, fresh(DEMO[0]), { x: 1, y: 0, tx: 1, ty: 0, a: Math.PI/2 }); spawn(); }   // up on the wall
export function endRun() {
  const { minute, close, lights, cheat, section } = G;
  G.mode = "over";
  startDemo();
  emit("over", { minute: Math.min(minute, END), finished: minute >= END, close, lights, cheat, section });
}

/* Dev tools: carry on from another minute. */
export function jump(minute) {
  const { lives, moved, close, lights, section } = G;
  Object.assign(G, fresh(clamp(minute, 0, END)), { lives, moved, close, lights, cheat: true, fade: 1, safe: .8 });
  spawn();
  if (G.section !== section) emit("section", { ...G.section, jumped: true });
}

/* ---------- What comes next ---------- */
/* The minute at which something this far away will arrive. It stops at the door until that has been placed. */
function arrival(z) {
  const m = G.minute + (z - G.dist)/speedAt(G.minute)/60, placed = G.things.find(t => t.kind === "door");
  if (G.through) return m;
  return placed ? Math.max(m, DOOR) : Math.min(m, DOOR - 1e-6);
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
  const c = Math.cos(G.roll), s = Math.sin(G.roll), x = dx*STEER*settings.sens, y = -dy*STEER*settings.sens;
  [G.tx, G.ty] = keepIn(G.tx + c*x - s*y, G.ty + s*x + c*y, Math.atan2(G.tx, -G.ty));
  G.moved += Math.hypot(x, y);
}
/* How far out the ship can be. On the wall it sits on its base, so it moves in as it grows taller. */
const outer = () => lerp(1 - HOVER - SHIP_R*G.tall, REACH, liftAt(G.minute));
/* The nearest place the ship is allowed to be: on the road, up the walls, or anywhere after takeoff. was is
   the angle it is coming from, so it cannot skip across the part of the ceiling that is still closed. */
function keepIn(x, y, was) {
  const climb = climbAt(G.minute), far = outer(), r = clamp(Math.hypot(x, y), far*(1 - liftAt(G.minute)), far);
  let a = Math.atan2(x, -y);
  if (climb < Math.PI) a = clamp(was + wrap(a - was), -climb, climb);
  return [Math.sin(a)*r, -Math.cos(a)*r, a];
}
function autopilot(dt, next, ahead) {
  const demo = isDemo(), speed = speedAt(G.minute);
  if (!next || ahead > speed*(demo ? 1 : .7)) return;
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

  const playing = G.mode === "play", demo = isDemo();
  if (playing && cheating()) G.cheat = true;
  const next = G.things.find(t => t.way && !t.gone && t.z + depth(t) > G.dist);

  /* Speed. Drops after a hit, and recovers. */
  const want = G.mode === "dying" ? 0 : 1;
  G.slow += (want - G.slow)*(1 - Math.exp(-dt*(want < G.slow ? 9 : 2.6)));
  const pace = dt*G.slow*(demo ? .7 : dev.speed);
  G.dist += speedAt(G.minute)*pace;
  G.minute += pace/60;
  if (!G.through && !(dev.clear && playing)) G.minute = Math.min(G.minute, DOOR - 1e-6);   // wait for the key
  if (demo && G.minute > DEMO[1]) startDemo();
  if (playing && G.minute >= END) return endRun();

  if (demo || playing && dev.auto) autopilot(dt, next, next ? next.z - G.dist : 0);
  if (playing && (G.keyX || G.keyY)) steer(G.keyX*dt*.95, G.keyY*dt*.95);
  moveShip(dt);
  moveCamera(dt);
  meet(dt, playing);
  const behind = G.dist - EYE/VIEW;
  G.things = G.things.filter(t => t.z > behind && t.gone < 1.75);
  spawn();

  const section = sectionAt(G.minute);
  if (section !== G.section) {
    G.section = section;
    if (playing) { emit("section", section); addLife(); }   // each new section gives a life back
  }
  G.hint = playing && !dev.auto && G.moved < .3;
}

function moveShip(dt) {
  const lift = liftAt(G.minute), before = G.x, ease = (rate) => 1 - Math.exp(-dt*rate);
  if (lift > 0 && lift < 1) { G.tx *= 1 - dt*.3; G.ty *= 1 - dt*.3; }   // the wall lets go
  [G.tx, G.ty] = keepIn(G.tx, G.ty, G.a);
  [G.x, G.y, G.a] = keepIn(G.x + (G.tx - G.x)*ease(26), G.y + (G.ty - G.y)*ease(26), G.a);
  G.vx += ((G.x - before)/Math.max(dt, .001) - G.vx)*ease(8);
  /* On the wall its base faces the wall. In the air it settles to the nearest quarter-turn. */
  G.tilt = lift > 0 ? G.tilt + (Math.round(G.tilt/(Math.PI/2))*Math.PI/2 - G.tilt)*ease(1.5) : G.a;
  if (lift === 0) G.high = Math.max(G.high, Math.abs(G.a));
  G.tall += (tallFrom(G.high, G.minute) - G.tall)*ease(3);
  G.safe = Math.max(0, G.safe - dt);
  G.hit *= Math.exp(-dt*3.2); G.shake *= Math.exp(-dt*5);
}

/* On the wall the camera hangs back towards the middle, to look down on the ship. In the air it follows. */
function moveCamera(dt) {
  const k = 1 - Math.exp(-dt*9), lift = liftAt(G.minute), { calm } = settings;
  G.camX += (G.x*lerp(.35, .6, lift) - G.camX)*k; G.camY += (G.y*lerp(-.25, .6, lift) - G.camY)*k;
  G.roll = calm ? 0 : clamp(G.vx*.035, -.12, .12);
  const bend = smooth(20, 160, G.dist)*(calm ? .4 : 1);
  G.bendX = bend*.0062*Math.sin(G.dist*.012); G.bendY = bend*.0046*Math.sin(G.dist*.0087 + 1.3);
}

/* ---------- Meeting things ---------- */
/* How far behind its z a thing can still be touched. */
const depth = t => t.kind === "block" ? t.l + .15 : t.kind === "barrier" || t.kind === "door" ? THICK : 0;
/* Room between the ship and a thing. Below zero is a hit, with a little forgiveness. */
function roomFrom(t) {
  if (t.kind !== "block") return roomAt(t.shape, G.x, G.y, SHIP_R*.8);
  const r = Math.hypot(G.x, G.y), over = 1 - t.h - (r + SHIP_R*G.tall*.8);
  return Math.max(over, Math.abs(wrap(t.a - Math.atan2(G.x, -G.y)))*r - t.w - SHIP_R*.75);
}
/* state: 0 ahead, 1 passing the ship, 2 behind. gone > 0 once smashed or caught. */
function meet(dt, playing) {
  for (const t of G.things) {
    if (t.gone) { t.gone += dt*4; continue; }
    const ahead = t.z - G.dist;
    if (t.kind === "door") openDoor(t, ahead, playing);
    if (t.state === 2 || ahead > (t.kind === "block" ? depth(t) : 0)) continue;
    if (t.kind === "light" || t.kind === "key") { t.state = 2; touch(t, playing); continue; }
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
  if (Math.hypot(t.x - G.x, t.y - G.y) > (t.kind === "key" ? .27 : .22)) return;
  t.gone = 1;
  if (t.kind === "key") { G.key = true; if (playing) emit("key"); return; }
  G.lights++;
  if (!playing) return;
  emit("light");
  if (G.lights%LIGHTS_PER_LIFE === 0) addLife();
}
/* The door only comes once the key is caught. The key flies ahead to it, and it opens. */
function openDoor(t, ahead, playing) {
  if (ahead < 20 && !t.open && playing) emit("door");
  t.open = Math.max(t.open, smooth(20, 7, ahead));
  t.shape.size = t.open*1.1;
  if (ahead < 0 && !G.through) { G.through = true; G.key = false; G.minute = Math.max(G.minute, DOOR); }
}
function strike(t) {
  t.gone = 1;
  if (dev.safe) { G.safe = .4; G.hit = .6; emit("blocked"); return; }
  G.lives--; G.safe = 1.5; G.hit = 1; G.shake = settings.calm ? 0 : 1; G.slow = .3;
  if (G.lives <= 0) G.mode = "dying";
  emit("hit"); emit("lives");
}
function addLife() { if (G.lives < MAX_LIVES) { G.lives++; emit("lives"); } }
