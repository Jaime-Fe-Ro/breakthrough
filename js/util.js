export const $ = id => document.getElementById(id);
export const TAU = Math.PI*2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a)*t;
export const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a), 0, 1); return t*t*(3 - 2*t); };
export const wrap = a => a - TAU*Math.round(a/TAU);   // an angle, the short way round
export const rand = (a, b) => a + Math.random()*(b - a);
export const pick = list => list[Math.floor(Math.random()*list.length)];
export const clock = m => { const s = Math.floor(m*60 + 1e-6); return `${Math.floor(s/60)}:${String(s%60).padStart(2, "0")}`; };
