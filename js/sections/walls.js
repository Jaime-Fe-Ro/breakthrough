/* 2. The walls. The ship can climb higher and higher, until it can go all the way round. The road
   fills up, so the way through is up the side, and lights lead to it. Climbing turns the square into a cube. */
import { climbAt, follow } from "../config.js";
import { clamp, pick, rand, wrap } from "../util.js";
import { row, trail } from "../things.js";

export default {
  id: "walls", name: "Walls", from: 3,
  fill(z, m, run) {
    const climb = climbAt(m), round = climb >= Math.PI, before = run.gap, wait = follow([[3, 1.35], [5, 1.15], [7, .95]], m);
    const far = 1.5*wait;                                  // how far round there is time to move
    if (round) run.gap = wrap(before + rand(.4, 1)*far*pick([-1, 1]));
    else {
      const side = (Math.sign(before) || 1)*(Math.random() < .3 ? -1 : 1);
      run.gap = clamp(side*climb*rand(.6, 1), before - far, before + far);
    }
    const roadworks = follow([[3, .5], [4.4, 1], [6, 1], [7, .7]], m), full = follow([[3, .3], [7, .75]], m);
    const things = row(z, { climb, gap: run.gap, room: follow([[3, .3], [7, .24]], m), full: a => Math.abs(a) < .75 ? roadworks : full });
    if (Math.random() < follow([[4, 1], [6, .4]], m)) things.unshift(...trail(run.lastZ, z, before, run.gap));
    return { things, wait };
  },
};
