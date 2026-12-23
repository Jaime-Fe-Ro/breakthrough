/* The shape of the world, shared by the rules and the picture.

   Where something is sideways is `u`, counted in cells round a square: 0-4 is the floor (left to
   right), 4-8 the right wall (going up), 8-12 the ceiling (right to left), 12-16 the left wall
   (going down). A line has only u = 2, a plane only the floor, a tunnel all 16. The 4th
   dimension adds `w`, 0 or 1: a second copy of the tunnel. */
export const RING = 16, FACE = 4, HALF = .4;   // HALF: half the ship's width, in cells

export const mod = (u, n = RING) => ((u % n) + n) % n;
export const apart = (a, b) => mod(a - b + RING/2) - RING/2;   // shortest way from b to a
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a)*t;
export const ease = t => t*t*(3 - 2*t);

/* The cells the ship covers at u, as bits. */
export const shipCells = u => (1 << Math.floor(mod(u - HALF))) | (1 << Math.floor(mod(u + HALF)));
/* The two cells either side of a whole-number u: the smallest hole the ship fits through. */
export const hole = k => (1 << mod(k - 1)) | (1 << mod(k));
export const ALL = 0xFFFF, FLOOR = 0xF;
