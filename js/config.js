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

/* ---------- The course ---------- */
export const speedAt = m => follow([[0, 14], [3, 17], [7, 19], [8, 18], [10, 21]], m);   // metres per second

/* How far up the walls the ship can go. Studs on the wall mark the edge. */
export const ROAD = .62;                 // the whole of the road, and no more
export const climbAt = m => follow([[2.4, ROAD], [3, 1], [4, 1.7], [5, 2.5], [5.8, Math.PI]], m);

/* 0 is held to the wall, 1 is free to fly anywhere. */
export const TAKEOFF = 7;
export const liftAt = m => follow([[TAKEOFF, 0], [TAKEOFF + .05, 1]], m);

/* The square rises into a cube with the highest point it has climbed to. By takeoff it is one anyway. */
export const tallFrom = (highest, m) => Math.max(smooth(.7, 2.2, highest), smooth(6, 6.9, m));

/* The door at the end of takeoff. The clock waits here until it has been opened with the key. */
export const DOOR = 8;

/* ---------- The ship ---------- */
export const SHIP_R = .085;              // half its width
export const HOVER = .03;                // gap between the ship and the wall
export const REACH = .84;                // how far from the centre it can fly
export const STEER = 2.7;                // distance moved per screen width dragged
export const MAX_LIVES = 3;
export const LIGHTS_PER_LIFE = 10;       // lights caught to get a life back

/* ---------- The view ---------- */
export const EYE = 3.1;                  // how far the ship is from the camera
export const VIEW = .56;                 // view units per metre; squeezes depth so gaps can be read earlier
export const THICK = .5/VIEW;            // barrier thickness
export const SEE = 92;                   // how far ahead things are placed

export const DEMO = [4.4, 9.8];          // the stretch that flies itself behind the menus
