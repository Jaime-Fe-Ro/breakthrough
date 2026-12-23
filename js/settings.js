/* Choices and best scores, kept in this browser. Works without storage too. */
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("bt." + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem("bt." + key, JSON.stringify(value)); } catch {} },
};

export const settings = {
  start: store.get("start", "tube"),
  sound: store.get("sound", true),
  calm: store.get("calm", matchMedia("(prefers-reduced-motion: reduce)").matches),
  sens: store.get("sens", 1),            // steering sensitivity
  dev: store.get("dev", false),          // dev panel available
};
export function save(key, value) { settings[key] = value; store.set(key, value); }

export const best = store.get("best", {});   // start id -> metres
/* The road has got longer twice. Where petals and hyperspace began each time, in metres: best scores
   move with them, once. */
const COURSES = [[560, 1150], [3160, 4500], [7300, 10270]];
const course = store.get("course", 1);
if (course < COURSES.length) {
  for (let i = course; i < COURSES.length; i++) {
    const [petals, hyper] = COURSES[i - 1], [newPetals, newHyper] = COURSES[i];
    for (const id in best) {
      const d = best[id];
      best[id] = Math.round(d < petals ? d*newPetals/petals
        : d < hyper ? newPetals + (d - petals)*(newHyper - newPetals)/(hyper - petals) : d + newHyper - hyper);
    }
  }
  store.set("best", best); store.set("course", COURSES.length);
}
export function saveBest(start, depth) { best[start] = depth; store.set("best", best); }

/* Dev panel switches. They last until the page closes. */
export const DEV_OFF = { speed: 1, safe: false, auto: false, clear: false, effect: "" };
export const dev = { ...DEV_OFF };
export const cheating = () => dev.safe || dev.auto || dev.clear || dev.speed !== 1;   // forcing a wall effect is only for looks

export const onComputer = matchMedia("(hover: hover) and (pointer: fine)").matches;
