/* Tuning: pacing, difficulty and where each stage begins. All distances are in metres. */
import { clamp, lerp, smooth } from "./util.js";

/* Space inside the tube: x and y with radius 1, z in metres. */
export const SHIP_Z = 2.2;               // ship's distance ahead of G.dist
export const SHIP_R = .095;              // ship's size when hitting things
export const REACH = .84;                // how far from the centre the ship can go
export const MAX_LIVES = 3;
export const STEER = 2.7;                // tube units moved per screen width dragged
export const TURN = 3;                   // the same for the left thumb, where 1 is centre to rim

/* What the shader sees. VIEW squeezes depth so gaps can be read earlier. */
export const EYE = 3.1;                  // depth of the ship; also SHIP_Z in shaders/scene.js
export const VIEW = .56;                 // shader units per metre
export const THICK = .5/VIEW;            // barrier thickness; .5 is also THICK in shaders/scene.js

/* Speed rises steadily up to the breakthrough. The come-up below is laid out in minutes of play,
   and atMinute turns those into metres, so changing COME_UP or the speeds keeps every stage in time. */
const COME_UP = 12, SLOW = 11, FAST = 17;                // minutes, and metres per second at each end
const LENGTH = COME_UP*60*(FAST - SLOW)/Math.log(FAST/SLOW);
export const atMinute = m => Math.round(SLOW*LENGTH/(FAST - SLOW)*(Math.pow(FAST/SLOW, m/COME_UP) - 1)/10)*10;
const inMetres = points => points.map(([m, value]) => [atMinute(m), value]);

/* The value at a depth, easing from each [metres, value] point to the next. */
function follow(points, d) {
  const i = points.findIndex(([at]) => at > d);
  if (i < 1) return points[i ? points.length - 1 : 0][1];   // past the last point, or before the first
  const [from, a] = points[i - 1], [to, b] = points[i];
  return lerp(a, b, smooth(from, to, d));
}

/* The come-up: [minutes, strength]. Each wave peaks higher than the last, and each lull is higher
   too. Wall effects, colours, sway and music all follow it. */
const WAVES = inMetres([
  [.75, 0],
  [2, .14], [2.4, .14], [2.9, .04],         // barely there, all in the flat square's time
  [3.1, .04],
  [4.2, .28], [4.6, .28], [5, .13],         // something is odd
  [5.2, .13],
  [6, .42], [6.5, .42], [6.9, .25],         // halfway
  [7.1, .25],
  [8.1, .62], [8.4, .62], [8.8, .38],       // strong, first petals
  [9, .38],
  [10.1, .86], [10.4, .86], [10.8, .6],     // nearly all petals
  [11, .6],
  [11.9, 1],                                // everything
]);
export const LULLS = [3, 5.1, 7, 8.9, 10.9].map(atMinute);   // wall effects change over in these
export const BREAK = [atMinute(COME_UP), atMinute(COME_UP) + 350];   // the tube unrolls onto the screen; no barriers in here
export const riseAt = d => follow(WAVES, d);
export const tripAt = d => smooth(.42, 1, riseAt(d));   // concrete turns into chrysanthemum
export const hyperAt = d => smooth(...BREAK, d);

/* The ship: a flat square for three minutes, then a cube. A second cube appears inside it and grows
   out through it. Halfway to the breakthrough they are nearly the same size, and stick there a while. */
export const cubeAt = d => smooth(atMinute(3), atMinute(4), d);
export const bornAt = d => smooth(atMinute(4.25), atMinute(4.75), d);
const OUTWARD = inMetres([[4.5, -1], [5.5, -.05], [6.5, .05], [COME_UP, 1]]);
export const outAt = d => follow(OUTWARD, d);           // the second cube: -1 inside the first, 0 level with it, 1 outside

/* How far the left thumb turns barriers through the 4th dimension: 0 not at all, 1 a full
   half-turn, which swaps solid and gap. It opens as the cubes come unstuck; barriers from FOLD
   on are built to need it. */
export const FOLD = atMinute(6.5);
export const reachAt = d => .3*smooth(atMinute(6.1), FOLD, d) + .7*clamp((d - FOLD - 50)/(BREAK[0] - FOLD - 50), 0, 1);

const PETALS = atMinute(9.3);             // where they begin to open
export const STARTS = [
  { id: "tube", name: "Tube", at: 0 },
  { id: "flower", name: "Chrysanthemum", at: PETALS },
  { id: "hyper", name: "Hyperspace", at: BREAK[1] },
];
/* Each one gives a life back. Names only show after a run, never during it. */
export const WORLDS = [
  { at: 0, name: "The square" },
  { at: LULLS[0], name: "The cube" },
  { at: LULLS[1], name: "The cube within" },
  { at: FOLD, name: "The fourth dimension" },
  { at: PETALS, name: "Chrysanthemum" },
  { at: LULLS[4], name: "Full bloom" },
  { at: BREAK[0], name: "Breakthrough" },
  { at: BREAK[1], name: "Hyperspace" },
  { at: BREAK[1] + 700, name: "Deeper" },
  { at: BREAK[1] + 1500, name: "Deeper still" },
  { at: BREAK[1] + 2500, name: "No floor" },
];
export const worldAt = d => WORLDS.filter(w => w.at <= d).length - 1;
export const DEMO = [BREAK[0] - 900, BREAK[1] + 1100];   // the stretch that flies itself behind the menus
export const DEEPEST = BREAK[1] + 3500;  // how far the dev panel can jump

/* Metres per second, and seconds between barriers. Turning needs more time than steering. */
export const speedAt = d => SLOW + (FAST - SLOW)*clamp(d/BREAK[0], 0, 1) + 7*clamp((d - BREAK[1])/2600, 0, 1);
export const intervalAt = d => d < BREAK[0]
  ? lerp(lerp(2, 1.55, clamp(d/FOLD, 0, 1)), 2.2, smooth(FOLD - 60, FOLD + 60, d))
  : lerp(2.2, 1.35, clamp((d - BREAK[1])/3000, 0, 1));

/* How tight barriers are, 0 to 1. See shapes.js. */
export const levelAt = d => d > BREAK[1] ? clamp(.4 + (d - BREAK[1])/3000, 0, 1)
  : d > FOLD ? .1 + .5*clamp((d - FOLD)/(BREAK[0] - FOLD), 0, 1) : .65*clamp(d/FOLD, 0, 1);
