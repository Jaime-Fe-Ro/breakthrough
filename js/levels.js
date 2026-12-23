/* What each dimension puts in your way. Everything sits on a beat, and is placed by first picking
   where the ship can be (`way`), then blocking around it, so there is always a way through. */
import { ALL, FACE, FLOOR, RING, clamp, hole, mod } from "./world.js";

/* gap: beats between things. every: one corner per so many things. solid: share of walls with no
   hole, which can only be blinked through. */
export const DIMS = [
  null,
  { bpm: 108, need: 2,  gap: [2, 3], every: 6, solid: 1 },
  { bpm: 116, need: 4,  gap: [2],    every: 5, solid: .2 },
  { bpm: 124, need: 8,  gap: [2],    every: 5, solid: .1 },
  { bpm: 132, need: 16, gap: [2],    every: 4, solid: .08 },
];

const int = (rand, lo, hi) => lo + Math.floor(rand()*(hi - lo + 1));

function step(dim, from, rand) {
  if (dim === 1) return { u: 2, w: 0 };
  if (dim === 2) {
    const u = rand() < .5 ? 1 + int(rand, 0, 2) : from.u < 2 ? 3 : 1;
    return { u: u === from.u ? (u === 2 ? 1 : 2) : u, w: 0 };
  }
  const flip = rand() < .3;
  let u = mod(from.u + (flip ? RING/2 + int(rand, -1, 1) : (rand() < .5 ? -1 : 1)*int(rand, 2, 4)));
  if (u % FACE === 0) u = mod(u + (rand() < .5 ? 1 : -1));   // not astride a corner
  const w = dim === 4 && rand() < .45 ? 1 - from.w : from.w;
  return { u, w, flip };
}

/* The blocked cells of one wall. `from` gets blocked so that staying put does not work. */
function wall(dim, from, safe, rand) {
  if (dim === 2) return FLOOR & ~hole(safe);
  const style = rand();
  let mask = 0;
  if (style < .25) mask = ALL;
  else if (style < .65) { for (let f = 0; f < 4; f++) if (rand() < .5) mask |= FLOOR << f*FACE; }
  else for (let c = 0; c < RING; c += 2) if (rand() < .5) mask |= 3 << c;
  mask |= hole(Math.round(from));
  return mask & ~hole(safe) & ALL;
}

/* Adds the next thing after `path`, and returns it. `path` remembers where the last one left you. */
export function next(dim, path, rand) {
  const d = DIMS[dim];
  path.beat += d.gap[int(rand, 0, d.gap.length - 1)];
  path.count++;
  const to = step(dim, path, rand);
  const thing = { beat: path.beat, way: { u: to.u, w: to.w }, state: 0 };

  if (path.count % d.every === 0) {
    Object.assign(thing, { kind: "corner", u: to.u, w: to.w });
  } else if (dim === 1 || rand() < d.solid) {
    thing.kind = "wall"; thing.solid = true;
    thing.way = { u: path.u, w: path.w, blink: true };
    thing.masks = [ALL, ALL];
    if (dim === 2) thing.masks = [FLOOR, FLOOR];
    return thing;                                   // you do not have to move for these
  } else {
    thing.kind = "wall";
    const here = wall(dim, path.u, to.u, rand);
    if (dim < 4) thing.masks = [here, here];
    else {                                          // the other slice is usually a worse place to be
      const other = wall(dim, path.u, rand() < .5 ? mod(to.u + RING/2) : clamp(mod(to.u + 6), 1, RING - 1), rand) | hole(to.u);
      thing.masks = to.w ? [other, here] : [here, other];
    }
  }
  path.u = to.u; path.w = to.w;
  return thing;
}
