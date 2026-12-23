/* 3. Takeoff. The cube leaves the wall and flies through barriers. Somewhere among them is a key.
   Once it is caught, the door to the next section comes. Until then there are more barriers, and more keys. */
import { DOOR, REACH, TAKEOFF, follow } from "../config.js";
import { rand } from "../util.js";
import { HOLE, makeBarrier } from "../shapes.js";
import { barrier, door, key, spiral } from "../things.js";

const FIRST_KEY = TAKEOFF + .35;

export default {
  id: "takeoff", name: "Takeoff", from: TAKEOFF,
  fill(z, m, run) {
    const n = run.placed, wait = follow([[TAKEOFF, 2], [DOOR, 1.7]], m);
    if (n === 0) return { things: spiral(z, z + 45, run.gap), wait: 3.6 };   // time to notice the wall has let go
    if (run.key && m > DOOR - .01) return { things: [door(z)], wait: 2.4 };
    /* The first few only open in the middle, away from the wall. */
    const things = [n < 4 ? barrier(z, makeBarrier(0, { type: HOLE, ang: 0, off: 0, size: .62 - n*.06 })) : barrier(z, makeBarrier(follow([[TAKEOFF, 0], [DOOR, .3]], m)))];
    const waiting = run.things.some(t => t.kind === "key" && !t.gone);
    if (m > FIRST_KEY && !run.key && !waiting && n%2) {
      const a = rand(-Math.PI, Math.PI), r = rand(.3, REACH*.75);
      things.push(key(z + wait*9, Math.sin(a)*r, -Math.cos(a)*r));           // about halfway to the next barrier
    }
    return { things, wait };
  },
};
