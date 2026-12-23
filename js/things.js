/* Everything that comes down the tunnel. Each thing has a kind and a z, in metres.
     block    small, on the wall: angle a, half-width w, height h, half-length l
     light    to catch, at x and y
     key      to catch, opens the door
     barrier  fills the tunnel except for its gaps, see shapes.js
     door     a barrier that the key opens
   way is where the autopilot should be: an angle on the wall, or x and y. Whoever places things
   makes sure it is clear. */
import { HOVER } from "./config.js";
import { TAU, clamp, lerp, pick, rand, wrap } from "./util.js";
import { DOORWAY } from "./shapes.js";
import { settings } from "./settings.js";

export const CONE = 0, DRUM = 1, BLOCK = 2;
const LOOKS = {
  [CONE]: () => ({ w: .07, h: .2, l: .125 }),
  [DRUM]: () => ({ w: .085, h: .22, l: .15 }),
  [BLOCK]: () => ({ w: rand(.12, .2), h: rand(.14, .2), l: .16 }),
};
const thing = (kind, z, rest) => ({ kind, z, gone: 0, state: 0, close: false, ...rest });
const block = (z, look, a, rest) => thing("block", z, { look, ...LOOKS[look](), a, roll: 0, ...rest });

/* A line of things right across, with one sure way through. full(angle) is how likely each place is to be taken. */
export function row(z, { climb, gap, room, full }) {
  const things = [];
  const line = (from, to) => {
    for (let at = from; to - at > .12;) {
      const b = block(z + rand(-.15, .15), pick([CONE, DRUM, BLOCK, BLOCK]), 0);
      b.w = Math.min(b.w, (to - at)/2);
      b.a = wrap(at + b.w);
      if (Math.random() < full(b.a)) things.push(b);
      at += b.w*2 + rand(.01, .05);
    }
  };
  if (climb >= Math.PI) line(gap + room, gap + TAU - room);
  else {                                 // up to just past the edges, unless that comes round to the gap from the other side
    line(Math.max(-climb - .12, gap + room - TAU), gap - room);
    line(gap + room, Math.min(climb + .12, gap - room + TAU));
  }
  if (things.length) things[0].way = { a: gap };
  return things;
}

/* A few things scattered about. The first is aimed at the ship; some roll across, but always end up clear of the gap. */
export function loose(z, { climb, gap, room, aim, count, roll }) {
  const things = [];
  for (let tries = 0; things.length < count && tries < 40; tries++) {
    const a = things.length ? rand(-climb, climb) : clamp(aim, -climb, climb), b = block(z + things.length*.8, pick([CONE, CONE, DRUM]), a);
    if (Math.abs(a - gap) < room + b.w) { if (!things.length) aim += a < gap ? -.05 : .05; continue; }
    if (things.some(o => Math.abs(o.a - a) < o.w + b.w)) continue;
    if (things.length && Math.random() < roll) { b.look = DRUM; b.roll = rand(.012, .03)*pick([-1, 1]); }
    things.push(b);
  }
  for (const b of things) b.way = { a: gap };
  return things;
}

/* Lights along the wall, from one way through to the next. */
export function trail(fromZ, toZ, fromA, toA) {
  const r = 1 - HOVER - .06, turn = wrap(toA - fromA);
  return [.45, .6, .75, .9].map(t => {
    const a = fromA + turn*Math.min(1, t*1.1);
    return thing("light", lerp(fromZ, toZ, t), { x: Math.sin(a)*r, y: -Math.cos(a)*r });
  });
}
/* Lights that lead off the wall and into the middle. */
export const spiral = (fromZ, toZ, a) => [0, 1, 2, 3, 4, 5].map(i => {
  const t = i/5, r = .85*(1 - t), at = a + t*2;
  return thing("light", lerp(fromZ, toZ, t), { x: Math.sin(at)*r, y: -Math.cos(at)*r });
});

export const key = (z, x, y) => thing("key", z, { x, y, way: { x, y } });
/* spin turns it as it comes, 0 to 1. It always unwinds to the angle that was checked. */
export const barrier = (z, made, spin = 0) => thing("barrier", z, { ...made, spin: spin*rand(.03, .08)*pick([-1, 1])*(settings.calm ? .4 : 1) });
export const door = z => thing("door", z, { shape: { type: DOORWAY, ang: 0, off: 0, size: 0 }, spin: 0, open: 0, way: { x: 0, y: 0 } });
