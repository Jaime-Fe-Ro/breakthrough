/* Drawing. One full-screen shader makes the picture, into one of two textures so each frame
   can echo the last; a second pass puts it on screen. This file turns game state into its numbers. */
import { $, clamp, smooth } from "./util.js";
import { BREAK, EYE, SHIP_Z, VIEW, atMinute, bornAt, cubeAt, hyperAt, outAt, reachAt, tripAt } from "./config.js";
import { G, thumbFor } from "./game.js";
import { alignment } from "./shapes.js";
import { EFFECTS, MOVING, effectsAt } from "./trip.js";
import { settings } from "./settings.js";
import sceneSource from "./shaders/scene.js";
import postSource from "./shaders/post.js";

const view = $("view");
export const gl = view.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
export const size = { w: 0, h: 0 };
let scene, post, targets = [], flip = 0, hasPrev = 0;
let scale = Math.max(1, Math.min(devicePixelRatio || 1, 2)*.8);   // drawn pixels per page pixel

const FULL_SCREEN = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2. - 1., 0., 1.); }`;

/* Returns the program p and its uniforms by name, u. */
function program(fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, FULL_SCREEN], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(p, i);
    u[name.replace("[0]", "")] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}
/* Also runs again if the phone takes the graphics context away and gives it back. */
export function setupGL() {
  scene = program(sceneSource); post = program(postSource);
  gl.bindVertexArray(gl.createVertexArray());
  targets = []; size.w = 0;
}
function makeTarget() {
  const tex = gl.createTexture(), fb = gl.createFramebuffer(), T = gl.TEXTURE_2D;
  gl.bindTexture(T, tex);
  gl.texImage2D(T, 0, gl.RGBA8, size.w, size.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, tex, 0);
  return { tex, fb };
}
function resize() {
  const w = Math.max(2, Math.round(view.clientWidth*scale)), h = Math.max(2, Math.round(view.clientHeight*scale));
  if (w === size.w && h === size.h) return;
  size.w = view.width = w; size.h = view.height = h; hasPrev = 0;
  for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
  targets = [makeTarget(), makeTarget()];
}

/* The ship: a square, then a cube, then two: a second one appears inside and passes out through the
   first (outAt in config.js). They are the two ends of a hypercube, w apart in the 4th dimension, and
   being nearer in w looks bigger. In hyperspace it stops spinning by itself and only the left thumb
   turns it, by the same angle and direction as the barriers. 16 corners, already projected; the last
   eight are the second cube. */
export const corners = new Float32Array(32);
const EYE_W = 3.2;                       // how far away the eye is in the 4th dimension
let yaw = 0, pitch = 0, drawnAt = 0;
function rotate(v, i, j, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), x = v[i], y = v[j];
  v[i] = c*x - s*y; v[j] = s*x + c*y;
}
function shipCorners(born, out) {
  const d = G.dist, cube = cubeAt(d), hand = smooth(.05, .5, out);   // how much the thumb turns it in 4D rather than tilting it
  const settle = smooth(atMinute(11), BREAK[0], d), dt = clamp(G.clock - drawnAt, 0, .1);
  drawnAt = G.clock;
  if (!cube) yaw = pitch = 0;
  yaw += dt*((1 - settle)*.9*cube - settle*.6*Math.sin(4*(yaw - .5)));   // a cube looks the same every quarter-turn
  pitch += dt*((1 - settle)*.6*cube - settle*2*Math.sin(pitch - .45));
  const tilt = 1.1*(1 - hand)*cube, far = Math.hypot(G.u, G.v), du = far > 1e-6 ? G.u/far : 1, dv = far > 1e-6 ? G.v/far : 0;
  const angle = Math.PI*Math.min(1, far)*reachAt(d)*hand, c = Math.cos(angle), s = Math.sin(angle);
  for (let i = 0; i < 16; i++) {
    const size = i & 8 ? born : 1, w = i & 8 ? out : -out;
    const v = [i & 1 ? size : -size, i & 2 ? size : -size, (i & 4 ? size : -size)*cube];
    rotate(v, 0, 2, yaw + G.u*tilt); rotate(v, 1, 2, pitch + G.vx*.12*cube + G.v*tilt); rotate(v, 0, 1, .4*cube - G.vx*.1);
    const along = v[0]*du + v[1]*dv, moved = along*c + w*s - along;
    const k = .068*(1 + .4*hand)*(EYE_W - Math.abs(out))/(EYE_W - (w*c - along*s))*3.6/(3.6 - v[2]*.7);
    corners[i*2] = (v[0] + moved*du)*k; corners[i*2 + 1] = (v[1] + moved*dv)*k;
  }
}

/* The nearest barriers, four numbers each. MAX_SEEN matches the array sizes in shaders/scene.js. */
const MAX_SEEN = 6;
const [shapes, waves, offsets, places] = Array.from({ length: 4 }, () => new Float32Array(MAX_SEEN*4));
const spark = new Float32Array(3);   // which way to turn for the next barrier, and how brightly to say so
function packBarriers() {
  places.fill(0); spark.fill(0);
  let i = 0, nextFound = false;
  for (const b of G.barriers) {
    if (i === MAX_SEEN) break;
    const rel = b.z - G.dist - SHIP_Z, z = EYE + rel*VIEW, { shape: s, wave: w } = b;
    if (z < EYE - .8) continue;
    const isNext = !nextFound && rel > -.1;
    nextFound ||= isNext;
    if (isNext && w.amp && G.mode !== "dying") {
      const [u, v] = thumbFor(b), du = u - G.u, dv = v - G.v, far = Math.hypot(du, dv) + 1e-4;
      spark.set([du/far, dv/far, smooth(.12, .5, far)*smooth(34, 24, rel)*(1 - alignment(b, G.n)**8)]);
    }
    const smashed = b.gone ? clamp(1.75 - b.gone, 0, 1) : 1;
    const opacity = smooth(EYE - .75, EYE - .05, z)*smooth(41, 31, z)*smashed;
    shapes.set([s.type, s.ang + b.spin*Math.max(0, rel), s.off, s.size], i*4);   // unwinds to the real angle on arrival
    waves.set([w.arms, w.wind, w.kx, w.amp], i*4);
    offsets.set([...b.c, smooth(.3, .97, alignment(b, G.n))], i*4);
    places.set([z, opacity, w.ky, isNext ? 1 : 0], i*4);
    i++;
  }
}
const effects = new Float32Array(EFFECTS.length), effect = name => effects[EFFECTS.indexOf(name)];

export function draw() {
  resize();
  const trip = tripAt(G.dist), hyper = hyperAt(G.dist), { calm } = settings, { w, h } = size;
  const now = targets[flip], before = targets[1 - flip], shake = G.shake*.05;
  const blink = G.mode === "dying" ? Math.max(0, 1 - G.dieT*1.6) : G.safe > 0 ? .6 + .4*Math.cos(G.safe*14) : 1;
  const born = bornAt(G.dist), out = outAt(G.dist);
  shipCorners(born, out); packBarriers();
  effectsAt(G.dist, G.plan, effects);
  if (calm) for (const name of MOVING) effects[EFFECTS.indexOf(name)] *= .4;

  let u = scene.u;
  gl.viewport(0, 0, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, now.fb); gl.useProgram(scene.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, before.tex); gl.uniform1i(u.uPrev, 0);
  gl.uniform2f(u.uRes, w, h);
  gl.uniform2f(u.uCamXY, G.camX + shake*Math.sin(G.clock*71), G.camY + shake*Math.sin(G.clock*83));
  gl.uniform2f(u.uBend, G.bendX, G.bendY);
  gl.uniform2f(u.uShip, G.x, G.y);
  gl.uniform1f(u.uTime, G.time);
  gl.uniform1f(u.uCam, G.dist*VIEW);
  gl.uniform1f(u.uRoll, G.roll);
  gl.uniform3fv(u.uTurn, G.n);
  gl.uniform2f(u.uTwin, born, born*smooth(.04, .4, Math.abs(out)));         // the second cube, and how far apart the two are
  gl.uniform3fv(u.uSpark, spark);
  gl.uniform1fv(u.uFx, effects);
  gl.uniform1f(u.uTrip, trip);                                              // 0 concrete, 1 full chrysanthemum
  gl.uniform1f(u.uHyper, hyper);                                            // 0 tube, 1 unrolled onto the screen
  gl.uniform1f(u.uDeep, Math.max(0, G.dist - BREAK[1] + 150)*.0016);        // slow palette drift in hyperspace
  gl.uniform1f(u.uBulge, (.13*trip*(calm ? .4 : 1) + .13*effect("breathe"))*(1 - hyper));             // breathing walls
  gl.uniform1f(u.uFeed, (.22*trip + .3*hyper)*(calm ? .5 : 1) + .3*effect("trails"));             // echo of the last frame
  gl.uniform1f(u.uHasPrev, hasPrev);
  gl.uniform1f(u.uBlink, blink);
  gl.uniform4fv(u.uA, shapes); gl.uniform4fv(u.uB, waves); gl.uniform4fv(u.uC, offsets); gl.uniform4fv(u.uZ, places);
  gl.uniform2fv(u.uV, corners);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  u = post.u;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(post.p);
  gl.bindTexture(gl.TEXTURE_2D, now.tex); gl.uniform1i(u.uTex, 0);
  gl.uniform2f(u.uRes, w, h);
  gl.uniform1f(u.uTime, G.clock%10);
  gl.uniform1f(u.uSplit, (.004 + .03*trip + .02*hyper + .05*G.hit)*(calm ? .3 : 1));
  gl.uniform1f(u.uHit, G.hit);
  gl.uniform1f(u.uFade, G.mode === "paused" ? .5 : .15 + .85*G.fade);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  flip = 1 - flip; hasPrev = 1;
}

/* Lowers the resolution until the phone keeps up. Undoes a drop that did not help,
   which means something else sets the pace, such as a 30 fps battery saver. */
let time = 0, frames = 0, slowest = 0, settled = false;
export function tuneResolution(ms) {
  if (settled || ms > 120) return;
  time += ms;
  if (++frames < 45) return;
  const average = time/frames;
  time = frames = 0;
  if (slowest && average > slowest*.93) { scale /= .82; settled = true; }
  else if (average > 19.5 && scale > .5) { slowest = average; scale *= .82; }
  else slowest = 0;
}
