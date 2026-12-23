/* Tuning: pacing, difficulty and where each stage begins. All distances are in metres. */
import { clamp, lerp, smooth } from "./util.js";

/* Space inside the tube: x and y with radius 1, z in metres. */
export const SHIP_Z = 2.2;               // ship's distance ahead of G.dist
export const SHIP_R = .095;              // ship's size when hitting things
export const REACH = .84;                // how far from the centre the ship can go
export const MAX_LIVES = 3;
export const STEER = 2.7;                // tube units moved per screen width dragged

/* What the shader sees. VIEW squeezes depth so gaps can be read earlier. */
export const EYE = 3.1;                  // depth of the ship; also SHIP_Z in shaders/scene.js
export const VIEW = .56;                 // shader units per metre
export const THICK = .5/VIEW;            // barrier thickness; .5 is also THICK in shaders/scene.js

export const TRIP = [140, 820];          // concrete turns into chrysanthemum
export const BREAK = [900, 1150];        // the tube unrolls onto the screen; no barriers in here
export const tripAt = d => smooth(...TRIP, d);
export const hyperAt = d => smooth(...BREAK, d);

export const STARTS = [
  { id: "tube", name: "Tube", at: 0 },
  { id: "flower", name: "Chrysanthemum", at: 560 },
  { id: "hyper", name: "Hyperspace", at: BREAK[1] },
];
export const WORLDS = [
  { at: 0, name: "The tube" },
  { at: 200, name: "Onset" },
  { at: 560, name: "Chrysan\u00adthemum" },   // soft hyphen, for narrow screens
  { at: BREAK[0], name: "Breakthrough" },
  { at: BREAK[1], name: "Hyperspace" },
  { at: 1700, name: "Deeper" },
  { at: 2400, name: "Deeper still" },
  { at: 3300, name: "No floor" },
];
export const worldAt = d => WORLDS.filter(w => w.at <= d).length - 1;

/* Metres per second, and seconds between barriers. */
export const speedAt = d => 11 + 6*clamp(d/900, 0, 1) + 7*clamp((d - 1150)/2200, 0, 1);
export const intervalAt = d => d < BREAK[0]
  ? lerp(1.55, .95, clamp(d/850, 0, 1))
  : lerp(1.4, .78, clamp((d - 1150)/1900, 0, 1));

/* How tight barriers are, 0 to 1. See makeShape() in shapes.js. */
export const levelAt = d => d > BREAK[1] ? clamp(.35 + (d - 1150)/2200, 0, 1) : clamp(d/850, 0, 1);
