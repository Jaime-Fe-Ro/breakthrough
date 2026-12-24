/* 3. Takeoff. A ring of ramps, all the way round, throws the cube into the air and this time it does
   not fall. The square must be full by then. After that it flies through barriers. */
import { COMEUP, TAKEOFF, follow } from "../config.js";
import { HOLE, makeBarrier } from "../shapes.js";
import { barrier, ring } from "../things.js";

export default {
  id: "takeoff", name: "Takeoff", from: TAKEOFF,
  fill(z, m, run) {
    const n = run.placed;
    if (n === 0) return { things: ring(z), wait: 3 };
    /* The first few only open in the middle, away from the wall. */
    const made = n < 4 ? makeBarrier(0, { type: HOLE, ang: 0, off: 0, size: .66 - n*.06 }) : makeBarrier(follow([[TAKEOFF, 0], [COMEUP, .3]], m));
    return { things: [barrier(z, made)], wait: follow([[TAKEOFF, 2], [COMEUP, 1.7]], m) };
  },
};
