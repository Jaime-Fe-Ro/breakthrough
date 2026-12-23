/* The sections of a run, in order. Each one is a file here with:

     id     used in saved best times, so never change it
     name   shown in the menus
     from   the minute it starts
     fill   (z, minute, run) => { things, wait }
            puts the next things at z, and says how many seconds until the next lot

   The run ends at the first section without a fill, which is where the game is built up to.
   What the ship can do at each minute (speed, climbing, flying) is in config.js. */
import road from "./road.js";
import walls from "./walls.js";
import takeoff from "./takeoff.js";
import comeup from "./comeup.js";
import next from "./next.js";

export const SECTIONS = [road, walls, takeoff, comeup, next];
export const BUILT = SECTIONS.filter(s => s.fill);
export const END = SECTIONS.find(s => !s.fill)?.from ?? Infinity;
export const sectionAt = minute => SECTIONS.findLast(s => s.from <= minute) ?? SECTIONS[0];
