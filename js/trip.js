/* What the walls do. Each effect is something people see on psychedelics. Every run draws its own
   order and mixes, so no two come up the same way. scene.js draws them, by this order. */
import { LULLS, riseAt } from "./config.js";
import { clamp, pick, rand, smooth } from "./util.js";
import { dev } from "./settings.js";

export const EFFECTS = [
  "breathe",   // walls swell and sink
  "flow",      // surfaces melt and drift
  "mirror",    // stains repeat in symmetry
  "sheen",     // oily colour moves over everything
  "lattice",   // honeycomb, one of the classic form constants
  "spiral",    // crossing spirals, another
  "ripple",    // rings run along the tunnel
  "eyes",      // the wall looks back
  "halo",      // rainbow rings around the lamps
  "lens",      // space swells and shrinks
  "trails",    // things leave copies of themselves
];
export const MOVING = ["breathe", "flow", "ripple", "lens", "trails"];   // reduced by calmer visuals
const LATER = ["lens", "trails", "eyes"];                                // too faint, or too much, to be the first wave
const DEEP = ["flow", "sheen", "lattice", "spiral", "ripple", "lens", "trails"];   // these work without a tube
const DEEP_LENGTH = 700;                                                 // metres each deep mix lasts

const shuffled = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/* A list of mixes, effect -> weight: one for each wave, then more for hyperspace. */
export function makePlan() {
  const [a, b, c, d, e, f] = shuffled(EFFECTS.filter(x => !LATER.includes(x)));
  const extra = shuffled([...LATER, e]);
  const plan = [
    { [a]: 1 },
    pick([{ [a]: 1.15, [b]: .5 }, { [b]: 1 }, { [b]: .8, [c]: .7 }]),
    { [pick([a, b])]: .7, [c]: 1, [extra[0]]: rand(.4, .8) },
    { [c]: .6, [d]: 1, [extra[1]]: rand(.4, .8), [a]: .5 },
    { [f]: 1, [d]: .5, [extra[2]]: rand(.4, .8), [b]: .5 },
    { [a]: .7, [b]: .7, [f]: .7, [extra[0]]: .6, [extra[2]]: .6 },
  ];
  for (let i = 0; i < 6; i++) {
    const [f, g, h] = shuffled(DEEP);
    plan.push({ [f]: .7, [g]: .5, [h]: .3 });
  }
  return plan;
}

/* Fills out with each effect's strength at a depth, crossing from one mix to the next in the lulls. */
export function effectsAt(d, plan, out) {
  const last = LULLS.length, strength = riseAt(d);
  let i = LULLS.filter(at => at <= d).length, from = LULLS[i - 1] ?? -1e4, to = LULLS[i] ?? 0;
  if (i === last) {
    const n = Math.floor((d - from)/DEEP_LENGTH);
    i += n; to = from + (n + 1)*DEEP_LENGTH; from += n*DEEP_LENGTH;
  }
  const wrap = n => n < plan.length ? n : last + 1 + (n - last - 1)%(plan.length - last - 1);
  const now = plan[wrap(i)], near = d - from < to - d ? plan[wrap(Math.max(0, i - 1))] : plan[wrap(i + 1)];
  const mix = .5*(1 - smooth(0, 60, Math.min(d - from, to - d)));   // half of each right at the change
  EFFECTS.forEach((name, k) => {
    out[k] = dev.effect ? (dev.effect === name ? Math.max(strength, .16) : 0)
      : clamp(strength*((now[name] ?? 0)*(1 - mix) + (near[name] ?? 0)*mix), 0, 1);
  });
  return out;
}
