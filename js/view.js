/* The picture: flat lines on black. One function, place(), turns a spot in the world into a spot on
   the screen. Growing a dimension only slides its settings from one dimension's to the next's. */
import { AHEAD, BLINK, G, MORPH, on } from "./game.js";
import { ncube } from "./shapes.js";
import { settings } from "./settings.js";
import { FACE, RING, apart, clamp, ease, lerp, mod } from "./world.js";

const ACCENT = [[255, 255, 255], [0, 229, 255], [150, 255, 60], [178, 120, 255], [255, 205, 40]];
const OTHER = [0, 229, 255];   // the slice you are not in
export const DANGER = [255, 59, 31];
const rgb = (c, a = 1) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;

let canvas, ctx, W = 0, H = 0;
let angle = 0, face = 0, camU = 2, viewW = 0, shake = 0, shards = [], last = 0;
const look = { spread: 0, fold: 0, four: 0, birth: 0, accent: ACCENT[0] };

export function initView(el) {
  canvas = el; ctx = canvas.getContext("2d");
  const size = () => {
    const ratio = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W*ratio); canvas.height = Math.round(H*ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  addEventListener("resize", size); size();
}

on("start", () => { angle = 0; face = 0; camU = 2; viewW = 0; shards = []; shake = 0; });
on("hit", () => { shake = 1; burst(DANGER, 14); });
on("corner", () => burst([255, 255, 255], 8));

function burst(colour, n) {
  const [x, y] = place(G.u, 0, .3, G.w);
  for (let i = 0; i < n; i++) {
    const a = i/n*Math.PI*2;
    shards.push({ x, y, vx: Math.cos(a)*260, vy: Math.sin(a)*260, life: .45, colour });
  }
}

/* ---------- Where things are on screen ---------- */
/* u: sideways, z: beats ahead, h: 0 on the surface to 1 standing up, w: which slice. */
export function place(u, z, h = 0, w = 0) {
  const { spread, fold } = look;
  const cell = Math.min(W*.2, H*.11), shipY = H*.76, beat = (shipY - H*.17)/6;
  const x = W/2 + (u - 2)*cell*lerp(.18, 1, spread), y = shipY - (z + h*.3)*beat;
  if (fold <= 0) return [x, y];

  const m = mod(u), side = Math.min(3, Math.floor(m/FACE)), k = m/FACE - side;
  let px = [-1 + 2*k, 1, 1 - 2*k, -1][side], py = [1, 1 - 2*k, -1, -1 + 2*k][side];
  const off = Math.abs(w - viewW)*look.four;       // the other slice sits inside, turned 45 degrees
  const c = Math.cos(angle + off*Math.PI/4), s = Math.sin(angle + off*Math.PI/4);
  [px, py] = [px*c - py*s, px*s + py*c];
  const near = 1/(1 + Math.max(-.6, z)*.5);
  const layer = 1 - .5*off;
  const r = Math.min(W*.46, H*.3)*near*layer*(1 - h*.42);
  const tx = W/2 + px*r, ty = H*.46 + py*r;
  if (fold >= 1) return [tx, ty];
  return [lerp(x, tx, fold), lerp(y, ty, fold)];
}

function line(points, colour, width = 1.5, close = false) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  if (close) ctx.closePath();
  ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke();
}
function fill(points, colour) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
}

/* ---------- Settings of the look for this moment ---------- */
function setLook() {
  const of = d => ({ spread: d >= 2 ? 1 : 0, fold: d >= 3 ? 1 : 0, four: d >= 4 ? 1 : 0, birth: d >= 1 ? 1 : 0 });
  let p = 1, from = G.dim;
  if (G.phase === "morph" && G.mode !== "home") { from = G.from; p = ease(clamp((G.phaseTime - .4)/(MORPH - 1), 0, 1)); }
  const a = of(from), b = of(G.dim);
  for (const key in a) look[key] = lerp(a[key], b[key], p);
  look.accent = ACCENT[from].map((c, i) => lerp(c, ACCENT[G.dim][i], p));
  return p;
}

/* How many beats ahead can be seen: less when flat, to leave the top for the goal shape. */
const sight = () => lerp(6, AHEAD - 1.5, look.fold);

/* ---------- The world ---------- */
function drawGrid(pulse) {
  const { accent, spread, fold, four, birth } = look;
  const far = sight(), scroll = mod(G.beat, 1);
  if (G.dim === 1) {                                 // the line itself
    const k = G.phase === "morph" && G.from === 0 ? birth : 1;
    line([place(2, -1.2), place(2, lerp(-1.2, far, k))], rgb(accent, .9), 2);
    for (let z = 1 - scroll; z < far*k; z++) {
      const [x, y] = place(2, z);
      line([[x - 6, y], [x + 6, y]], rgb(accent, .35 + .3*pulse), 1.5);
    }
    if (G.phase !== "morph" || G.from !== 1) return;
  }
  const whole = fold > 0, rails = whole ? RING : FACE;
  for (const w of four > .01 ? [1 - G.w, G.w] : [0]) {
    const other = four > .01 && w !== G.w;
    const colour = other ? OTHER : accent;
    for (let u = 0; u <= (whole ? RING - 1 : FACE); u++) {
      const floor = u <= FACE, edge = u % FACE === 0;
      const alpha = (floor ? 1 : fold)*(edge ? .85 : .28)*(other ? (edge ? .7 : .5)*four : 1);
      const points = [];
      for (let z = -.6; z <= far; z += z < 1 ? .4 : 1.2) points.push(place(u, z, 0, w));
      line(points, rgb(colour, alpha), edge ? 1.8 : 1);
    }
    for (let z = 1 - scroll; z < far; z++) {
      const ring = [];
      for (let u = 0; u <= rails; u++) ring.push(place(u, z, 0, w));
      const beatNo = Math.round(G.beat + z), strong = mod(beatNo, 4) === 0;
      line(ring, rgb(colour, ((strong ? .42 : .2) + .12*pulse)*(1 - z/far)*(other ? .8*four : 1)*(spread || fold)), 1);
    }
  }
  if (four > .5) for (let u = 0; u < RING; u += FACE)       // the edges that make it a tesseract
    line([place(u, 0, 0, 0), place(u, 0, 0, 1)], rgb(OTHER, .65*four), 1.5);
}

function drawWall(t, z) {
  const full = G.dim === 1 ? FACE : G.dim === 2 ? FACE : RING;
  const fade = clamp((sight() + .5 - z)/1.5, 0, 1)*(z < 0 ? clamp(1 + z*1.6, 0, 1) : 1);
  if (fade <= 0) return;
  const tall = t.solid ? .5 : .85;
  const layers = G.dim === 4 ? [1 - G.w, G.w] : [0];
  for (const w of layers) {
    const other = G.dim === 4 && w !== G.w, mask = t.masks[w];
    for (let c = 0; c < full; c++) {
      if (!(mask >> c & 1)) continue;
      if (t.solid && c > 0 && G.dim < 3) continue;    // one bar right across
      const to = t.solid && G.dim < 3 ? FACE : c + 1;
      const quad = [place(c, z, 0, w), place(to, z, 0, w), place(to, z, tall, w), place(c, z, tall, w)];
      if (t.solid) {                                  // hollow and striped: blink through it
        fill(quad, rgb(DANGER, (other ? .05 : .16)*fade));
        line(quad, rgb(DANGER, (other ? .3 : 1)*fade), other ? 1 : 2, true);
        ctx.setLineDash([3, 5]);
        line([place(c, z, tall/2, w), place(to, z, tall/2, w)], rgb([255, 255, 255], (other ? .2 : .9)*fade), 2);
        ctx.setLineDash([]);
      } else if (other) {                             // dashed: what is waiting in the other slice
        if (z > 4) continue;
        ctx.setLineDash([4, 3]);
        line(quad, rgb(DANGER, .7*fade), 1, true);
        ctx.setLineDash([]);
      } else {
        fill(quad, rgb(DANGER, lerp(.85, .35, clamp(z/6, 0, 1))*fade));
        line(quad, rgb(DANGER, fade), 1.5, true);
      }
    }
  }
}

function drawShape(n, x, y, size, colour, width, options) {
  const { points, edges } = ncube(n, options);
  const at = points.map(([px, py]) => [x + px*size, y + py*size]);
  for (const [a, b] of edges) line([at[a], at[b]], colour, width);
  return at;
}
const dot = (x, y, r, colour) => fill([[x - r, y], [x, y - r], [x + r, y], [x, y + r]], colour);

function drawCorner(t, z) {
  if (t.state === 2) return;
  const fade = clamp((sight() + .5 - z)/1.5, 0, 1)*(z < 0 ? clamp(1 + z*2, 0, 1) : 1);
  const [x, y] = place(t.u, z, .3, t.w), [x2] = place(t.u + 1, z, .3, t.w), [, y2] = place(t.u + 1, z, .3, t.w);
  const size = clamp(Math.hypot(x2 - x, y2 - y)*.32, 4, 22);
  const other = G.dim === 4 && t.w !== G.w;
  const a = fade*(other ? .4 : 1);
  dot(x, y, size*(other ? .35 : .65), `rgba(255,255,255,${a})`);
  ctx.save(); ctx.translate(x, y); ctx.rotate(G.time*2.4);
  line([[-size, -size], [size, -size], [size, size], [-size, size]], `rgba(255,255,255,${a*.8})`, 1.5, true);
  ctx.restore();
}

function drawShip(p) {
  const [x, y] = place(G.u, 0, .26, G.w);
  const cell = Math.min(W*.2, H*.11), size = cell*.34;
  const out = G.blink > 0, hurt = G.hurt > 0 && Math.floor(G.hurt*10) % 2 === 0;
  const colour = out ? rgb(look.accent, .9) : hurt ? rgb(DANGER) : "#fff";
  const scale = out ? 1 + .5*(1 - G.blink/BLINK) : 1;
  const n = G.phase === "morph" ? (p > 0 ? G.dim : G.from) : G.dim;
  const options = { turn: G.time*(n >= 4 ? 1.3 : .8), grow: G.phase === "morph" ? p : 1 };
  if (out) ctx.setLineDash([4, 4]);
  if (n === 0) dot(x, y, 7, colour);
  else if (n === 1) {
    const h = size*scale*(options.grow);
    line([[x, y - h], [x, y + h]], colour, 3);
    dot(x, y - h, 5, colour); dot(x, y + h, 5, colour);
  } else {
    const at = drawShape(n, x, y, size*scale*(n > 2 ? 1.2 : .8), colour, out ? 1.5 : 2.4, options);
    for (const [px, py] of at) dot(px, py, 2.6, colour);
  }
  ctx.setLineDash([]);
}

/* The shape you are building, with a dot for each corner: what you have, then what you collect. */
function drawGoal() {
  const n = Math.min(5, G.dim + 1), have = 1 << G.dim, x = W/2, y = Math.max(46, H*.075);
  const size = n <= 2 ? 24 : n === 3 ? 28 : n === 4 ? 30 : 32;
  const { points, edges } = ncube(n, { turn: G.time*.35, deep: 1.8 });
  const at = points.map(([px, py]) => n === 1 ? [x + py, y + px*size] : [x + px*size, y + py*size]);
  const lit = i => i < have + G.count;
  for (const [a, b] of edges) line([at[a], at[b]], rgb(look.accent, lit(a) && lit(b) ? .95 : .18), 1.3);
  at.forEach(([px, py], i) => dot(px, py, lit(i) ? 3.2 : 2, lit(i) ? "#fff" : "rgba(255,255,255,.28)"));
}

function drawLives() {
  for (let i = 0; i < 3; i++) {
    const x = 18 + i*19, y = 22;
    const box = [[x, y], [x + 12, y], [x + 12, y + 12], [x, y + 12]];
    if (i < G.lives) fill(box, "#fff"); else line(box, "rgba(255,255,255,.35)", 1, true);
  }
}

/* How to do the newest thing, shown with a fingertip and no words. */
function drawGesture() {
  const morph = G.phase === "morph";
  if (!(morph && G.phaseTime > 1.4) && !(G.phase === "run" && G.phaseTime < 3 && G.count === 0)) return;
  const t = G.time % 1.2, x = W/2, y = H*.9, r = 13;
  const finger = (dx, dy, a = 1) => { dot(x + dx, y + dy, r, `rgba(255,255,255,${a*.9})`); };
  const ripple = (dx, dy, k) => { const s = r + k*26; line([[x + dx - s, y + dy - s], [x + dx + s, y + dy - s], [x + dx + s, y + dy + s], [x + dx - s, y + dy + s]], `rgba(255,255,255,${1 - k})`, 1.5, true); };
  if (G.dim === 1) { finger(0, 0, t < .25 ? 1 : .45); if (t < .6) ripple(0, 0, t/.6); }
  else if (G.dim === 2) {
    const dx = Math.sin(G.time*3)*W*.2;
    line([[x - W*.2, y], [x + W*.2, y]], "rgba(255,255,255,.25)", 1); finger(dx, 0);
  } else if (G.dim === 3) {
    const k = ease(clamp(t/.5, 0, 1));
    line([[x, y + 14], [x, y - 62]], "rgba(255,255,255,.25)", 1); finger(0, 14 - 76*k, t < .7 ? 1 : .2);
    line([[x - 9, y - 52], [x, y - 62], [x + 9, y - 52]], "rgba(255,255,255,.7)", 2);
  } else {                                            // one finger holds, a second taps
    finger(-W*.18, 0, .8); finger(W*.18, 0, t < .25 ? 1 : .35); if (t < .6) ripple(W*.18, 0, t/.6);
  }
}

/* The dot everything comes from, on the title screen and at the end. */
function drawSeed(pulse) {
  const x = W/2, y = H*.52, beat = mod(performance.now()/1000*1.6, 1);
  const s = 14 + beat*70;
  line([[x - s, y], [x, y - s], [x + s, y], [x, y + s]], `rgba(255,255,255,${(1 - beat)*.5})`, 1.5, true);
  dot(x, y, 10 + (settings.calm ? 0 : pulse*3), "#fff");
}

export function draw(now) {
  const dt = Math.min(.05, (now - last)/1000 || 0); last = now;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  if (G.mode === "home" || G.mode === "won" || G.mode === "over") { drawSeed(Math.max(0, 1 - mod(now/1000*1.6, 1)*3)); return; }

  const p = setLook();
  const rate = k => 1 - Math.exp(-k*dt);
  /* The world turns in quarter turns, to keep the face you are on at the bottom. */
  const centre = face*FACE + FACE/2;
  if (Math.abs(apart(mod(G.u), centre)) > FACE/2 + .25) face = Math.floor(mod(G.u)/FACE);
  const target = G.dim >= 3 ? face*Math.PI/2 : 0;
  angle += Math.atan2(Math.sin(target - angle), Math.cos(target - angle))*rate(settings.calm ? 7 : 13);
  viewW += (G.w - viewW)*rate(14);
  camU += apart(G.u, camU)*rate(10);
  shake = Math.max(0, shake - dt*3.5);

  const pulse = settings.calm ? 0 : Math.max(0, 1 - mod(G.beat, 1)*3);
  ctx.save();
  if (shake && !settings.calm) ctx.translate((Math.random() - .5)*shake*18, (Math.random() - .5)*shake*18);

  drawGrid(pulse);
  const shown = G.things.filter(t => t.beat - G.beat > -.7 && t.beat - G.beat < AHEAD - 1).sort((a, b) => b.beat - a.beat);
  let shipDrawn = false;
  for (const t of shown) {
    const z = t.beat - G.beat;
    if (z < 0 && !shipDrawn) { drawShip(p); shipDrawn = true; }
    (t.kind === "wall" ? drawWall : drawCorner)(t, z);
  }
  if (!shipDrawn) drawShip(p);
  ctx.restore();

  for (const s of shards) { s.life -= dt; s.x += s.vx*dt; s.y += s.vy*dt; line([[s.x, s.y], [s.x - s.vx*.04, s.y - s.vy*.04]], rgb(s.colour, clamp(s.life*3, 0, 1)), 2); }
  shards = shards.filter(s => s.life > 0);

  if (G.hurt > .8) line([[3, 3], [W - 3, 3], [W - 3, H - 3], [3, H - 3]], rgb(DANGER, (G.hurt - .8)*2.4), 6, true);
  drawGoal(); drawLives(); drawGesture();
}
