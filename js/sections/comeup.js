/* 4. The come-up. For two minutes nothing happens: only barriers, slowly getting tighter.
   What it leads to is in next.js. */
import { DOOR, follow } from "../config.js";
import { rand } from "../util.js";
import { makeBarrier } from "../shapes.js";
import { barrier } from "../things.js";

export default {
  id: "comeup", name: "Come-up", from: DOOR,
  fill(z, m) {
    const level = follow([[DOOR, .25], [10, .75]], m);
    return { things: [barrier(z, makeBarrier(level), Math.random() < level ? level : 0)], wait: follow([[DOOR, 1.7], [10, 1.35]], m)*rand(.92, 1.1) };
  },
};
