/* Choices and best times, kept in this browser. Works without storage too. */
import { COMEUP, END, TAKEOFF, WALLS } from "./config.js";
import { lerp } from "./util.js";

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem("bt." + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem("bt." + key, JSON.stringify(value)); } catch {} },
};

export const settings = {
  start: store.get("start", "road"),     // id of the section runs start at
  sound: store.get("sound", true),
  calm: store.get("calm", matchMedia("(prefers-reduced-motion: reduce)").matches),
  sens: store.get("sens", 1),            // steering sensitivity
  dev: store.get("dev", false),          // dev panel available
};
export function save(key, value) { settings[key] = value; store.set(key, value); }

/* Section id -> furthest minute reached when starting there. Times from when the course took ten minutes are
   moved to the same place on the shorter one. */
const LONG = [0, 3, 7, 8, 10], NOW = [0, WALLS, TAKEOFF, COMEUP, END];
function shorten(minute) {
  const i = Math.max(1, LONG.findIndex(at => at >= minute));
  return lerp(NOW[i - 1], NOW[i], (minute - LONG[i - 1])/(LONG[i] - LONG[i - 1]));
}
export const best = store.get("times", null) ?? Object.fromEntries(Object.entries(store.get("reached", {})).map(([id, m]) => [id, shorten(m)]));
export function saveBest(start, minute) { best[start] = minute; store.set("times", best); }

/* Dev panel switches. They last until the page closes. */
export const DEV_OFF = { speed: 1, safe: false, auto: false, clear: false };
export const dev = { ...DEV_OFF };
export const cheating = () => dev.safe || dev.auto || dev.clear || dev.speed !== 1;

export const onComputer = matchMedia("(hover: hover) and (pointer: fine)").matches;
