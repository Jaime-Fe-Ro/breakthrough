/* 1. The road. A flat square that only moves side to side, dodging small things. Easy to
   understand, but it starts straight away and aims at you. The walls begin to open near the end. */
import { climbAt, follow } from "../config.js";
import { clamp, pick, rand } from "../util.js";
import { loose, row, trail } from "../things.js";

export default {
  id: "road", name: "Road", from: 0,
  fill(z, m, run) {
    const climb = climbAt(m), before = run.gap, wait = follow([[0, 1.6], [.6, 1.15], [1.5, .95], [3, .8]], m);
    const room = follow([[0, .27], [3, .2]], m);
    /* The way through is never where the ship is now, so standing still does not work. */
    const side = run.a > climb*.5 ? -1 : run.a < -climb*.5 ? 1 : pick([-1, 1]);
    run.gap = clamp(run.a + side*rand(.35, .75), -climb, climb);

    const things = Math.random() < follow([[0, .35], [3, .6]], m)
      ? row(z, { climb, gap: run.gap, room, full: () => follow([[0, .75], [2, 1]], m) })
      : loose(z, { climb, gap: run.gap, room, aim: run.a, count: Math.round(follow([[0, 2], [3, 4]], m)), roll: follow([[.3, 0], [1.2, .5]], m) });
    if (m > 2.5) things.unshift(...trail(run.lastZ, z, before, run.gap));   // the first lights, leading off the road
    return { things, wait: wait*rand(.9, 1.15) };
  },
};
