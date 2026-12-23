/* Saved choices and best results. Keys start with "bt.d." so they cannot clash with the first game. */
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem("bt.d." + key)) ?? fallback; } catch { return fallback; }
}
export function write(key, value) {
  try { localStorage.setItem("bt.d." + key, JSON.stringify(value)); } catch {}
}
export const settings = {
  sound: read("sound", true),
  calm: read("calm", matchMedia("(prefers-reduced-motion: reduce)").matches),
  reached: read("reached", 1),   // the highest dimension a run has got to
  best: read("best", 0),         // fastest finish from the line, in seconds
};
