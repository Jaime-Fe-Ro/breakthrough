/* Drawing. One full-screen shader makes the picture, into one of two textures so each frame
   can echo the last; a second pass puts it on screen. This file turns game state into its numbers. */
import { $, clamp, lerp, smooth } from "./util.js";
import { EYE, SHIP_Z, VIEW, hyperAt, tripAt } from "./config.js";
import { G } from "./game.js";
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

/* The ship: a cube whose fourth axis unfolds as the tube comes apart. 16 corners, already projected. */
const corners = new Float32Array(32);
function turn(v, i, j, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), x = v[i], y = v[j];
  v[i] = c*x - s*y; v[j] = s*x + c*y;
}
function shipCorners(hyper) {
  const t = G.clock;
  for (let i = 0; i < 16; i++) {
    const v = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, (i & 8 ? 1 : -1)*hyper];
    turn(v, 0, 2, t*.9); turn(v, 1, 2, t*.6 + G.vx*.12); turn(v, 0, 1, .4 - G.vx*.1);
    turn(v, 0, 3, (t*.8 + G.w*Math.PI/2)*hyper); turn(v, 2, 3, t*.5*hyper);
    const k = .068*lerp(1, 2.4/(3 - v[3]), hyper)*3.6/(3.6 - v[2]*.7);
    corners[i*2] = v[0]*k; corners[i*2 + 1] = v[1]*k;
  }
}

/* The nearest barriers, four numbers each. MAX_SEEN matches the array sizes in shaders/scene.js. */
const MAX_SEEN = 6;
const sliceA = new Float32Array(MAX_SEEN*4), sliceB = new Float32Array(MAX_SEEN*4), place = new Float32Array(MAX_SEEN*4);
function packBarriers() {
  place.fill(0);
  let i = 0, nextFound = false;
  for (const b of G.barriers) {
    if (i === MAX_SEEN) break;
    const rel = b.z - G.dist - SHIP_Z, z = EYE + rel*VIEW;
    if (z < EYE - .8) continue;
    const spin = b.spin*Math.max(0, rel);   // unwinds to the real angle on arrival
    for (const [to, s] of [[sliceA, b.A], [sliceB, b.B || b.A]]) to.set([s.type, s.ang + spin, s.off, s.size], i*4);
    const isNext = !nextFound && rel > -.1;
    nextFound ||= isNext;
    const smashed = b.gone ? clamp(1.75 - b.gone, 0, 1) : 1;
    const opacity = smooth(EYE - .75, EYE - .05, z)*smooth(41, 31, z)*smashed;
    place.set([z, opacity, b.B ? 1 : 0, isNext ? 1 : 0], i*4);
    i++;
  }
}

export function draw() {
  resize();
  const trip = tripAt(G.dist), hyper = hyperAt(G.dist), { calm } = settings, { w, h } = size;
  const now = targets[flip], before = targets[1 - flip], shake = G.shake*.05;
  const blink = G.mode === "dying" ? Math.max(0, 1 - G.dieT*1.6) : G.safe > 0 ? .6 + .4*Math.cos(G.safe*14) : 1;
  shipCorners(hyper); packBarriers();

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
  gl.uniform1f(u.uPhase, G.w*G.w*(3 - 2*G.w));
  gl.uniform1f(u.uTrip, trip);                                              // 0 concrete, 1 full chrysanthemum
  gl.uniform1f(u.uHyper, hyper);                                            // 0 tube, 1 unrolled onto the screen
  gl.uniform1f(u.uDeep, Math.max(0, G.dist - 1000)*.0016);                  // slow palette drift in hyperspace
  gl.uniform1f(u.uBulge, .13*trip*(1 - hyper)*(calm ? .4 : 1));             // breathing walls
  gl.uniform1f(u.uFeed, (.22*trip + .3*hyper)*(calm ? .5 : 1));             // echo of the last frame
  gl.uniform1f(u.uHasPrev, hasPrev);
  gl.uniform1f(u.uBlink, blink);
  gl.uniform4fv(u.uA, sliceA); gl.uniform4fv(u.uB, sliceB); gl.uniform4fv(u.uZ, place);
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
