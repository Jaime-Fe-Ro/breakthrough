/* Drawing. Each frame: the tunnel fills the screen, solid things go in front of it, then see-through
   and glowing things from far to near, then the ship. A last pass finishes the picture. */
import { $, clamp, lerp, smooth } from "./util.js";
import { EYE, SHIP_R, VIEW, climbAt, liftAt, speedAt } from "./config.js";
import { G, isLive } from "./game.js";
import { settings } from "./settings.js";
import { CARD, FULL_SCREEN } from "./shaders/common.js";
import tunnelSource from "./shaders/tunnel.js";
import { BLOCK_FRAGMENT, BLOCK_VERTEX, VERTICES } from "./shaders/block.js";
import barrierSource from "./shaders/barrier.js";
import glowSource from "./shaders/glow.js";
import { SHIP_FRAGMENT, SHIP_VERTEX } from "./shaders/ship.js";
import postSource from "./shaders/post.js";

const view = $("view");
export const gl = view.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
export const size = { w: 0, h: 0 };
let programs = {}, canvas = null, picture = null;                // canvas has depth and smooth edges; picture is what the last pass reads
let scale = Math.max(1, Math.min(devicePixelRatio || 1, 2)*.8);   // drawn pixels per page pixel

/* A program p, with its uniforms as functions by name: set.uShip(x, y, z), or set.uList(array). */
export function program(vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const set = {}, numbers = { [gl.FLOAT]: 1, [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4 };
  for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) {
    const { name, type, size } = gl.getActiveUniform(p, i), at = gl.getUniformLocation(p, name), n = numbers[type];
    set[name.replace("[0]", "")] = size > 1 ? list => gl[`uniform${n}fv`](at, list) : n ? (...x) => gl[`uniform${n}f`](at, ...x) : x => gl.uniform1i(at, x);
  }
  return { p, set };
}
/* Also runs again if the phone takes the graphics context away and gives it back. */
export function setupGL() {
  programs = {
    tunnel: program(FULL_SCREEN, tunnelSource), block: program(BLOCK_VERTEX, BLOCK_FRAGMENT), barrier: program(CARD, barrierSource),
    glow: program(CARD, glowSource), ship: program(SHIP_VERTEX, SHIP_FRAGMENT), post: program(FULL_SCREEN, postSource),
  };
  gl.bindVertexArray(gl.createVertexArray());
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  canvas = picture = null; size.w = 0;
}
function resize() {
  const w = Math.max(2, Math.round(view.clientWidth*scale)), h = Math.max(2, Math.round(view.clientHeight*scale));
  if (w === size.w && h === size.h) return;
  size.w = view.width = w; size.h = view.height = h;
  if (canvas) {
    for (const { fb } of [canvas, picture]) gl.deleteFramebuffer(fb);
    for (const b of canvas.buffers) gl.deleteRenderbuffer(b);
    gl.deleteTexture(picture.tex);
  }
  canvas = { fb: gl.createFramebuffer(), buffers: [] };
  gl.bindFramebuffer(gl.FRAMEBUFFER, canvas.fb);
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  for (const [format, attachment] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
    const b = gl.createRenderbuffer(); canvas.buffers.push(b);
    gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, b);
  }
  const T = gl.TEXTURE_2D;
  picture = { fb: gl.createFramebuffer(), tex: gl.createTexture() };
  gl.bindTexture(T, picture.tex); gl.texStorage2D(T, 1, gl.RGBA8, w, h);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, picture.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, picture.tex, 0);
}

const viewZ = z => EYE + (z - G.dist)*VIEW;
let camera = [0, 0];                     // with any shake
/* Where a point lands on the screen, from the middle, in screen widths. Matches project() in shaders/common.js. */
function onScreen(x, y, z) {
  const c = Math.cos(G.roll), s = Math.sin(G.roll), px = (x - camera[0] + G.bendX*z*z)/z/.74, py = (y - camera[1] + G.bendY*z*z)/z/.74;
  return [c*px + s*py, c*py - s*px];
}

/* The ship's eight corners on screen, from its middle. On the wall it is a tile, as tall as it has climbed.
   In the air it is a cube, turning slowly. */
const corners = new Float32Array(16);
function shipCorners(lift, middle) {
  const calm = settings.calm ? .3 : 1, yaw = lift*(.5*Math.sin(G.clock*.7)*calm + G.vx*.12), pitch = lift*(.45 + .3*Math.sin(G.clock*.5)*calm);
  const turn = G.tilt - G.vx*.07, along = lerp(1.6, 1, G.tall);
  const [cy, sy, cp, sp, ct, st] = [yaw, pitch, turn].flatMap(a => [Math.cos(a), Math.sin(a)]);
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? 1 : -1, y = (i & 2 ? 1 : -1)*G.tall, z = i & 4 ? along : -along;
    const x1 = cy*x - sy*z, z1 = sy*x + cy*z, y1 = cp*y - sp*z1, z2 = sp*y + cp*z1;
    const [px, py] = onScreen(G.x + (ct*x1 - st*y1)*SHIP_R, G.y + (st*x1 + ct*y1)*SHIP_R, EYE + z2*SHIP_R);
    corners[i*2] = px - middle[0]; corners[i*2 + 1] = py - middle[1];
  }
}
const quad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

function drawBlocks() {
  const { p, set } = programs.block;
  gl.useProgram(p);
  for (const t of G.things) {
    if (t.kind !== "block") continue;
    set.uA(t.a + t.roll*Math.max(t.z - G.dist, 0), t.w, t.h, viewZ(t.z));
    set.uB(t.l*VIEW, t.look, clamp(t.gone/1.75, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, VERTICES);
  }
}
function drawGlow(isKey, x, y, z, half, brightness) {
  const { p, set } = programs.glow;
  gl.useProgram(p); set.uPlace(x, y, z, half); set.uGlow(isKey ? 1 : 0, brightness, G.clock*2.4);
  quad();
}
/* Barriers, the door, lights and the key, far to near. */
function drawClear() {
  const { p, set } = programs.barrier, next = G.things.find(t => t.shape && t.z > G.dist), door = G.things.find(t => t.kind === "door");
  for (const t of G.things.filter(t => t.kind !== "block").sort((a, b) => b.z - a.z)) {
    const z = viewZ(t.z), left = t.gone ? clamp(1.75 - t.gone, 0, 1) : 1;
    if (z < .1) continue;
    if (!t.shape) { drawGlow(t.kind === "key", t.x, t.y, z, (t.kind === "key" ? .42 : .17)*Math.max(1, t.gone*1.4), left*smooth(50, 30, z)); continue; }
    const opacity = smooth(EYE - .75, EYE - .05, z)*smooth(50, 36, z)*left, s = t.shape;
    if (opacity < .004) continue;
    gl.useProgram(p);
    set.uPlace(0, 0, z, 1.02);
    set.uShape(s.type, s.ang + t.spin*Math.max(0, t.z - G.dist), s.off, s.size);   // unwinds to the real angle on arrival
    set.uState(opacity, t === next ? 1 : 0, t.open ?? -1);
    quad();
  }
  if (G.key) {                           // carried beside the ship, then it flies ahead to the door
    const go = door ? smooth(34, 18, door.z - G.dist) : 0, a = G.clock*1.7;
    drawGlow(true, lerp(G.x + Math.cos(a)*.24, 0, go), lerp(G.y + Math.sin(a)*.24, 0, go), lerp(EYE - .55, door ? viewZ(door.z) - .05 : EYE, go), lerp(.17, .42, go), 1 - (door?.open ?? 0));
  }
}

export function draw() {
  resize();
  const { calm } = settings, { w, h } = size, shake = G.shake*.05, lift = liftAt(G.minute);
  const blink = G.mode === "dying" ? Math.max(0, 1 - G.dieT*1.6) : G.safe > 0 && isLive() ? .6 + .4*Math.cos(G.safe*14) : 1;
  camera = [G.camX + shake*Math.sin(G.clock*71), G.camY + shake*Math.sin(G.clock*83)];
  for (const { p, set } of Object.values(programs)) {
    gl.useProgram(p);
    set.uRes?.(w, h); set.uCam?.(...camera); set.uBend?.(G.bendX, G.bendY); set.uRoll?.(G.roll);
    set.uTravel?.(G.dist*VIEW - EYE);
  }
  gl.viewport(0, 0, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, canvas.fb);
  gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);

  const { tunnel, ship, post } = programs, climb = climbAt(G.minute), later = climbAt(G.minute + .05);
  gl.useProgram(tunnel.p);
  tunnel.set.uShip(G.x, G.y, blink*(1 - .5*lift));
  tunnel.set.uClimb(climb, (later - climb)/(.05*60*speedAt(G.minute)*VIEW));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  drawBlocks();
  gl.enable(gl.BLEND); gl.depthMask(false);
  drawClear();
  const middle = onScreen(G.x, G.y, EYE);
  shipCorners(lift, middle);
  gl.useProgram(ship.p);
  ship.set.uMiddle(...middle); ship.set.uCorners(corners); ship.set.uBlink(blink);
  quad();

  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, canvas.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, picture.fb);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.useProgram(post.p); gl.bindTexture(gl.TEXTURE_2D, picture.tex);
  post.set.uTex(0); post.set.uTime(G.clock%10); post.set.uHit(G.hit);
  post.set.uSplit((.004 + .05*G.hit)*(calm ? .3 : 1));
  post.set.uFade(G.mode === "paused" ? .5 : .15 + .85*G.fade);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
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
