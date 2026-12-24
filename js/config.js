/* Tuning that spans the whole run. Time is in minutes of play, and lengths along the tunnel are in metres.
   Across the tunnel, 1 is the centre to the wall. Angles start at the road and grow to the right:
   0 is the road, PI/2 the right wall, PI the ceiling. */
import { lerp, smooth } from "./util.js";

/* The value at a minute, easing from each [minute, value] point to the next. */
export function follow(points, minute) {
  const i = points.findIndex(([at]) => at > minute);
  if (i < 1) return points[i ? points.length - 1 : 0][1];   // past the last point, or before the first
  const [from, a] = points[i - 1], [to, b] = points[i];
  return lerp(a, b, smooth(from, to, minute));
}

/* ---------- The course: when each section starts ---------- */
export const TAB = 1;                    // the acid tab is on the road from here. The clock waits at WALLS until it is taken
export const WALLS = 2;
export const TAKEOFF = 4.5;              // the clock waits here for the ring of ramps, where the square must be full
export const COMEUP = 5.5;
export const END = 7;

export const speedAt = m => follow([[0, 14], [WALLS, 17], [TAKEOFF, 19], [COMEUP, 18.5], [END, 21]], m);   // metres per second

/* The level starts flat and curls up into the tunnel: 0 is flat, 1 is round, as it is once the walls open.
   Only the picture curls. Everything else works as if it were always round, see curl(). */
export const curlAt = m => follow([[.3, 0], [WALLS, 1]], m);
/* Where a point of the round tunnel is drawn. Its angle and its height off the wall stay the same, the wall
   just bends less. The same maths as curl() in shaders/common.js. */
export function curl(x, y, k) {
  if (k >= 1) return [x, y];
  k = Math.max(k, .001);
  const s = Math.atan2(x, -y), h = 1 - Math.hypot(x, y), half = Math.sin(k*s/2);
  return [(1 - k*h)*Math.sin(k*s)/k, -1 + h*Math.cos(k*s) + 2*half*half/k];
}

/* How far up the walls the ship can go. The road runs up as far as that. */
export const ROAD = .62;                 // the whole of the road, and no more
export const climbAt = m => follow([[1.7, ROAD], [2.1, 1], [2.7, 1.7], [3.2, 2.5], [3.7, Math.PI]], m);

/* How hard a jump falls back: 1 is a drop, 0 is not at all. See flight.js. */
export const SIDES = 2.75;               // ramps move from the road to the walls
export const fallAt = m => follow([[SIDES, 1], [TAKEOFF - .2, .12]], m);

/* How likely it is that a ramp can be missed for free, by driving round it. */
export const skipAt = m => follow([[WALLS, 1], [SIDES, .6], [3.4, 0]], m);

/* The square rises into a cube with the highest point it has climbed to. By takeoff it is one anyway. */
export const tallFrom = (highest, m) => Math.max(smooth(.7, 2.2, highest), smooth(3.7, 4.4, m));

/* Lights fill the square. Runs that start later have some already. */
export const FULL = 16;
export const lightsFrom = m => m >= TAKEOFF ? FULL : m >= WALLS ? 6 : 0;

/* ---------- The ship ---------- */
export const SHIP_R = .085;              // half its width
export const HOVER = .03;                // gap between the ship and the wall
export const REACH = .84;                // how far from the centre it can fly
export const STEER = 2.7;                // distance moved per screen width dragged
export const MAX_LIVES = 3;

/* ---------- The view ---------- */
export const EYE = 3.1;                  // how far the ship is from the camera
export const VIEW = .56;                 // view units per metre; squeezes depth so gaps can be read earlier
export const THICK = .5/VIEW;            // barrier thickness
export const SEE = 92;                   // how far ahead things are placed

export const DEMO = [0, TAB - .2];       // the stretch that plays itself behind the menus: the road, before the tab
