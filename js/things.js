/* Everything that comes down the tunnel. Each thing has a kind and a z, in metres.
     block    small, on the wall: angle a, half-width w, height h, half-length l
     ramp     the same, but it throws the ship into the air. last is the ring that takes off for good
     light    a ball to catch, at x and y
     tab      the acid tab, on the road at angle a
     barrier  fills the tunnel except for its gaps, see shapes.js
   way is where the autopilot should be: an angle on the wall, or x and y. Whoever places things
   makes sure it is clear. */
import { HOVER } from "./config.js";
import { TAU, clamp, pick, rand, wrap } from "./util.js";
import { RAMP_HEIGHT } from "./flight.js";
import { settings } from "./settings.js";

export const CONE = 0, DRUM = 1, BLOCK = 2, RAMP = 3;
const LOOKS = {
  [CONE]: () => ({ w: .07, h: .2, l: .125 }),
  [DRUM]: () => ({ w: .085, h: .22, l: .15 }),
  [BLOCK]: () => ({ w: rand(.12, .2), h: rand(.14, .2), l: .16 }),
};
const thing = (kind, z, rest) => ({ kind, z, gone: 0, state: 0, close: false, roll: 0, ...rest });
const block = (z, look, a) => thing("block", z, { look, ...LOOKS[look](), a });

/* A line of things right across, with one sure way through at the angle gap. Without a gap there is no way
   but over. full(angle) is how likely each place is to be taken. */
export function row(z, { climb, gap, room = 0, full = () => 1 }) {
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
  if (gap === undefined) line(-Math.min(climb + .12, Math.PI), Math.min(climb + .12, Math.PI));
  else if (climb >= Math.PI) line(gap + room, gap + TAU - room);
  else {                                 // up to just past the edges, unless that comes round to the gap from the other side
    line(Math.max(-climb - .12, gap + room - TAU), gap - room);
    line(gap + room, Math.min(climb + .12, gap - room + TAU));
  }
  if (things.length && gap !== undefined) things[0].way = { a: gap };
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

const onWall = (a, height) => { const r = 1 - HOVER - height; return { x: Math.sin(a)*r, y: -Math.cos(a)*r }; };
export const light = (z, x, y, way) => thing("light", z, { x, y, way });
export const lightOnWall = (z, a) => { const { x, y } = onWall(a, .07); return light(z, x, y, { a }); };
export const tab = (z, a) => thing("tab", z, { a, ...onWall(a, .12), way: { a } });

export const ramp = (z, a, w, fall, rest) => thing("ramp", z, { look: RAMP, a, w, h: RAMP_HEIGHT, l: 1.1, fall, ...rest });
/* All the way round, so nobody can miss it. */
export const ring = z => Array.from({ length: 12 }, (_, i) => ramp(z, wrap(i*TAU/12), .25, 0, { last: true }));

/* spin turns it as it comes, 0 to 1. It always unwinds to the angle that was checked. */
export const barrier = (z, made, spin = 0) => thing("barrier", z, { ...made, spin: spin*rand(.03, .08)*pick([-1, 1])*(settings.calm ? .4 : 1) });
