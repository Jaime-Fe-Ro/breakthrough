/* Music and effects, all synthesised. The mix opens up a little with each section. */
import { clamp, pick } from "./util.js";
import { COMEUP, END, FULL, TAKEOFF, WALLS, follow } from "./config.js";
import { G, isLive, on } from "./game.js";
import { settings } from "./settings.js";

const ROOT = 36.71;                          // D1
const SCALE = [0, 1, 4, 5, 7, 8, 11];        // double harmonic
const hz = i => ROOT*Math.pow(2, (SCALE[((i%7) + 7)%7] + 12*Math.floor(i/7))/12);

/* How full the music is, 0 to 1. It drops back for the come-up, where nothing happens yet. */
const energyAt = m => follow([[0, .05], [WALLS, .25], [TAKEOFF - .1, .5], [TAKEOFF + .1, .7], [COMEUP, .7], [COMEUP + .2, .2], [END, .35]], m);

let ac, out, echo, filter;
let nextBeat = 0, beat = 0;

/* Browsers only allow sound from a tap or key press, which is where runs start and resume. */
function wake() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  out = ac.createGain(); out.gain.value = 0;
  out.connect(ac.createDynamicsCompressor()).connect(ac.destination);

  echo = ac.createDelay(1.5); echo.delayTime.value = .36;
  const feedback = ac.createGain(); feedback.gain.value = .5;
  const soft = ac.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 2200;
  echo.connect(soft).connect(feedback).connect(echo); feedback.connect(out);

  filter = ac.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 160; filter.Q.value = 5;
  const drone = ac.createGain(); drone.gain.value = .13;
  filter.connect(drone).connect(out);
  for (const [multiple, detune] of [[2, -7], [2, 6], [3, 3], [1, 0]]) {
    const o = ac.createOscillator();
    o.type = "sawtooth"; o.frequency.value = ROOT*multiple; o.detune.value = detune;
    o.connect(filter); o.start();
  }
  nextBeat = ac.currentTime + .1; ac.resume();
}

function note(freq, t, len, vol, { type = "triangle", wet = 0, slideTo = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + .008);
  g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out);
  if (wet) { const send = ac.createGain(); send.gain.value = wet; g.connect(send).connect(echo); }
  o.start(t); o.stop(t + len + .02);
}
function hiss(t, len, vol, from, to) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate*len), ac.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random()*2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buffer; f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t);
}

function playBeat(t, energy) {
  const s = beat%16;
  if (s%4 === 0) note(120, t, .2, .55, { type: "sine", slideTo: 38 });
  if ([2, 3, 6, 10, 11, 14].includes(s)) note(hz(pick([0, 0, 7, 1]))*2, t, .16, .1 + .06*energy, { type: "sawtooth" });
  if (s%2 === 0 && Math.random() < .1 + .6*energy) note(hz(21 + pick([0, 2, 4, 6, 7, 9])), t, .3, .045 + .03*energy, { wet: .5 });
  if (s%4 === 2) hiss(t, .05, .05 + .05*energy, 7000, 5000);
}

/* Called every frame: follows the game and schedules the next few beats. */
export function updateSound() {
  if (!ac) return;
  const audible = settings.sound && isLive(), t = ac.currentTime, energy = energyAt(G.minute);
  out.gain.setTargetAtTime(audible ? .75 : 0, t, audible ? .15 : .35);
  filter.frequency.setTargetAtTime((150 + 700*energy)*(.35 + .65*G.slow), t, .1);
  if (!audible) { nextBeat = t + .1; return; }
  if (nextBeat < t) nextBeat = t + .02;
  while (nextBeat < t + .12) {
    playBeat(nextBeat, energy);
    beat++;
    nextBeat += 60/(92 + 24*clamp(G.minute/END, 0, 1))/4;
  }
}

/* Effects */
const effect = (name, fn) => on(name, data => { if (ac && settings.sound && ac.state === "running") fn(ac.currentTime, data); });
const chime = (t, notes, gap, len, vol) => notes.forEach((n, i) => note(hz(n), t + i*gap, len, vol, { wet: .8 }));
effect("pass", (t, close) => { hiss(t, .18, .12, 900, 260); if (close) note(hz(30), t, .35, .12, { wet: .8 }); });
effect("light", (t, full) => {              // climbs the scale as the square fills
  note(hz(21 + Math.round(14*G.lights/FULL)), t, .4, .1, { type: "sine", wet: .7 });
  if (full) chime(t + .1, [28, 30, 32, 35], .07, 1.1, .1);
});
effect("tab", t => { chime(t, [21, 22, 25, 29], .1, 1.6, .1); note(hz(7), t, 2, .16, { type: "sine", slideTo: hz(8) }); });
effect("jump", (t, last) => { hiss(t, last ? 1.6 : .5, .3, 300, last ? 4000 : 1800); if (last) chime(t, [14, 18, 21, 25, 28, 32], .1, 1.6, .1); });
effect("land", t => note(90, t, .18, .4, { type: "sine", slideTo: 40 }));
effect("failed", t => { note(hz(14), t, 1, .14, { type: "sawtooth", wet: .5, slideTo: hz(7) }); note(hz(16), t, 1, .1, { type: "sawtooth", wet: .5, slideTo: hz(8) }); });
effect("hit", t => { hiss(t, .7, .8, 1800, 90); note(150, t, .6, .6, { type: "square", wet: .3, slideTo: 30 }); });
effect("section", (t, section) => { if (!section.jumped) chime(t, [14, 16, 18, 21, 25], .09, 1.4, .1); });

on("start", wake);
on("resume", wake);
on("over", () => { if (ac) ac.resume(); });
on("pause", () => { if (ac) ac.suspend(); });
