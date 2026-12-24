/* 1. The road. A flat square that only moves side to side, dodging small things. Easy to understand,
   but it aims at you. After a minute there is an acid tab on the road, and the walls open once it is taken. */
import { FULL, TAB, WALLS, climbAt, follow, speedAt } from "../config.js";
import { clamp, pick, rand } from "../util.js";
import { lightOnWall, loose, row, tab } from "../things.js";

export default {
  id: "road", name: "Road", from: 0,
  fill(z, m, run) {
    const climb = climbAt(m), n = run.placed, room = follow([[0, .27], [WALLS, .2]], m);
    let wait = follow([[0, 1.6], [.4, 1.15], [1, .95], [WALLS, .8]], m)*rand(.9, 1.15);
    /* The way through is never where the ship is now, so standing still does not work. */
    const side = run.a > climb*.5 ? -1 : run.a < -climb*.5 ? 1 : pick([-1, 1]);
    run.gap = clamp(run.a + side*rand(.35, .75), -climb, climb);

    const things = Math.random() < follow([[0, .35], [WALLS, .6]], m)
      ? row(z, { climb, gap: run.gap, room, full: () => follow([[0, .75], [1.3, 1]], m) })
      : loose(z, { climb, gap: run.gap, room, aim: run.a, count: Math.round(follow([[0, 2], [WALLS, 4]], m)), roll: follow([[.3, 0], [.9, .5]], m) });

    /* Now and then something to take, before the next lot. The tab comes round again until it is taken. */
    const midway = () => z + wait*speedAt(m)*.55, waiting = run.things.some(t => t.kind === "tab" && !t.gone);
    if (m >= TAB && !run.tab && !waiting && n%4 === 0) { wait = 1.7; things.push(tab(midway(), rand(-.4, .4))); }
    else if (n%12 === 5 && run.lights < FULL) { wait += .25; things.push(lightOnWall(midway(), rand(-climb, climb)*.9)); }
    return { things, wait };
  },
};
