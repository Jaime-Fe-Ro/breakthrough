/* All synthesised, and played on the game's own half-beats. Each dimension adds a layer:
   the kick, then bass, hats and a lead. */
import { G, on } from "./game.js";
import { settings } from "./settings.js";

let ac, out;

/* Browsers only allow sound after a tap or key press. */
export function wake() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    out = ac.createGain(); out.gain.value = .6;
    out.connect(ac.createDynamicsCompressor()).connect(ac.destination);
  }
  ac.resume();
}

function tone(freq, len, vol, type = "square", slideTo = 0, delay = 0) {
  if (!ac || !settings.sound) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + .006);
  g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len + .02);
}
function hiss(len, vol, from) {
  if (!ac || !settings.sound) return;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate*len), ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random()*2 - 1)*(1 - i/data.length);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buffer; f.type = "highpass"; f.frequency.value = from; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start();
}

const note = i => 55*Math.pow(2, i/12);
const BASS = [0, 0, 12, 0, 3, 0, 10, 7], LEAD = [24, 31, 36, 27, 34, 31, 39, 36];

on("tick", half => {
  const s = ((half % 16) + 16) % 16, down = s % 2 === 0;
  if (down) tone(130, .18, .7, "sine", 40);
  if (G.dim >= 2 && !down) tone(note(BASS[(s >> 1) % 8]), .16, .16, "sawtooth");
  if (G.dim >= 3) hiss(down ? .03 : .06, down ? .06 : .1, 7000);
  if (G.dim >= 4) tone(note(LEAD[(s + (half >> 4)) % 8]), .12, .05);
});
on("blink", () => tone(900, .1, .1, "square", 1800));
on("flip", () => tone(220, .14, .16, "square", 660));
on("slice", () => { tone(660, .2, .12, "triangle", 165); tone(990, .2, .08, "triangle", 247); });
on("corner", n => { tone(note(36 + [0, 3, 7, 10][n % 4]), .3, .2, "triangle"); tone(note(48 + [0, 3, 7, 10][n % 4]), .3, .08, "square", 0, .06); });
on("hit", () => { tone(90, .4, .5, "sawtooth", 30); hiss(.3, .35, 500); });
on("grow", dim => { for (let i = 0; i < 1 << dim; i++) tone(note(24 + i*3 % 24 + dim*2), .5, .09, "square", 0, .5 + i*(2/(1 << dim))); });
on("won", () => { for (let i = 0; i < 12; i++) tone(note(48 - i*3), .4, .12, "triangle", 0, i*.1); });
on("pause", () => ac?.suspend());
on("resume", wake);
