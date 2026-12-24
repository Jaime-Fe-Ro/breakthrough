/* 4. The come-up. Nothing happens yet: only barriers, slowly getting tighter. What it leads to is in next.js. */
import { COMEUP, END, follow } from "../config.js";
import { rand } from "../util.js";
import { makeBarrier } from "../shapes.js";
import { barrier } from "../things.js";

export default {
  id: "comeup", name: "Come-up", from: COMEUP,
  fill(z, m) {
    const level = follow([[COMEUP, .25], [END, .75]], m);
    return { things: [barrier(z, makeBarrier(level), Math.random() < level ? level : 0)], wait: follow([[COMEUP, 1.7], [END, 1.35]], m)*rand(.92, 1.1) };
  },
};
