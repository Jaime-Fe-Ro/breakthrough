/* 2. Walls and ramps. The ship can climb higher and higher, until it can go all the way round, and ramps
   throw it over what is in the way. They start in the middle of the road, then move up the sides. Every
   jump falls back, but less each time. Climbing turns the square into a cube. */
import { FULL, SIDES, TAKEOFF, WALLS, climbAt, fallAt, follow, skipAt, speedAt } from "../config.js";
import { clamp, pick, rand, wrap } from "../util.js";
import { arc } from "../flight.js";
import { light, lightOnWall, ramp, row } from "../things.js";

export default {
  id: "walls", name: "Walls", from: WALLS,
  fill(z, m, run) { return run.placed%3 === 0 ? jump(z, m, run) : dodge(z, m, run); },
};

/* One ramp on the road, or one on each side. Beyond them the way is blocked, and now and then a light
   over it. At first only the part behind the ramp is blocked, so it can be driven round. */
function jump(z, m, run) {
  const fall = fallAt(m), climb = climbAt(m), high = Math.min(climb*.85, follow([[SIDES, .75], [TAKEOFF, 1.5]], m));
  const angles = m < SIDES ? [0] : [-high, high], things = angles.map(a => ramp(z, a, m < SIDES ? .3 : .24, fall));
  const nearest = angles.reduce((a, b) => Math.abs(wrap(b - run.gap)) < Math.abs(wrap(a - run.gap)) ? b : a);
  things[0].way = { a: nearest };
  const over = z + things[0].l + arc(angles[0], fall).top.time*speedAt(m);
  const behind = a => angles.some(b => Math.abs(wrap(a - b)) < things[0].w + .1) ? 1 : 0;
  if (run.placed > 0) things.push(...row(over, { climb, full: Math.random() < skipAt(m) ? behind : undefined }));   // the first ramp is only for fun
  if (run.lights < FULL && run.placed%2 === 0) for (const a of angles) { const { top } = arc(a, fall); things.push(light(over, top.x, top.y)); }
  const { time, land } = arc(nearest, fall);
  run.gap = clamp(land, -climb, climb);
  return { things, wait: time + 1.1 };
}

/* A row with one sure way through. The road fills up first, so the way is up the side. */
function dodge(z, m, run) {
  const climb = climbAt(m), before = run.gap, late = m > TAKEOFF - .7;
  let wait = follow([[WALLS, 1.35], [TAKEOFF, 1.05]], m);
  const far = 1.4*wait;                                  // how far round there is time to move
  if (climb >= Math.PI) run.gap = wrap(before + rand(.4, 1)*far*pick([-1, 1]));
  else {
    const side = (Math.sign(before) || pick([-1, 1]))*(Math.random() < .3 ? -1 : 1);
    run.gap = clamp(side*climb*rand(.6, 1), before - far, before + far);
  }
  const roadworks = follow([[WALLS, .5], [3, 1]], m), full = follow([[WALLS, .3], [TAKEOFF, .7]], m);
  const things = row(z, { climb, gap: run.gap, room: follow([[WALLS, .3], [TAKEOFF, .24]], m), full: a => Math.abs(a) < .75 ? roadworks : full });
  if (run.lights < FULL && Math.random() < (late ? 1 : .3)) {   // a last chance to fill up
    wait += .25;
    things.push(lightOnWall(z + wait*speedAt(m)*.5, clamp(run.gap + rand(-.5, .5), -climb, climb)));
  }
  return { things, wait };
}
