/* How the ship moves through the air after a ramp. Early jumps are thrown up and dropped. Later ones
   lose their speed in the middle and float down, until there is no falling left.
   A body has a place tx, ty and a speed fx, fy. */
import { lerp } from "./util.js";

const GRAVITY = 5.3;
export const RAMP_HEIGHT = .2;

/* Off the wall, straight towards the middle. */
export function leap(body, a, fall) {
  const speed = lerp(1.6, 2.9, fall);
  body.fx = -Math.sin(a)*speed; body.fy = Math.cos(a)*speed;
}
export function fly(body, fall, dt) {
  const drag = Math.exp(-dt*lerp(1.6, .2, fall));
  body.fy -= GRAVITY*fall*dt;
  body.fx *= drag; body.fy *= drag;
  body.tx += body.fx*dt; body.ty += body.fy*dt;
}
/* How much steering does in the air. */
export const handling = fall => lerp(1, .4, fall);

/* The jump from a ramp when nobody steers: how long it lasts, where it lands, and its point nearest the middle. */
export function arc(a, fall) {
  const r = .95 - RAMP_HEIGHT, body = { tx: Math.sin(a)*r, ty: -Math.cos(a)*r };
  let time = 0, top = { r: 9 };
  leap(body, a, fall);
  do {
    fly(body, fall, .01); time += .01;
    const now = Math.hypot(body.tx, body.ty);
    if (now < top.r) top = { r: now, time, x: body.tx, y: body.ty };
  } while (time < .15 || time < 5 && Math.hypot(body.tx, body.ty) < .93);
  return { time, land: Math.atan2(body.tx, -body.ty), top };
}
