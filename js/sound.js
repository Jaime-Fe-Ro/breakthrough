/* Music and effects, all synthesised. The mix opens up as the trip deepens. */
import { clamp, pick } from "./util.js";
import { BREAK, hyperAt, reachAt, riseAt } from "./config.js";
import { G, isLive, on } from "./game.js";
import { settings } from "./settings.js";

const ROOT = 36.71;                          // D1
const SCALE = [0, 1, 4, 5, 7, 8, 11];        // double harmonic
const hz = i => ROOT*Math.pow(2, (SCALE[((i%7) + 7)%7] + 12*Math.floor(i/7))/12);

let ac, out, echo, filter, fold;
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
  /* The 4th dimension: two voices that bend with the left thumb and fall into tune when the way opens. */
  const gain = ac.createGain(), send = ac.createGain(); gain.gain.value = 0; send.gain.value = .6;
  gain.connect(out); gain.connect(send).connect(echo);
  fold = { gain, voices: [0, 1].map(() => { const o = ac.createOscillator(); o.type = "sine"; o.connect(gain); o.start(); return o; }) };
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

function playBeat(t, trip, hyper) {
  const s = beat%16;
  if (s%4 === 0) note(120, t, .2, .55, { type: "sine", slideTo: 38 });
  if ([2, 3, 6, 10, 11, 14].includes(s)) note(hz(pick([0, 0, 7, 1]))*2, t, .16, .1 + .06*trip, { type: "sawtooth" });
  if (s%2 === 0 && Math.random() < .15 + .55*trip) note(hz(21 + pick([0, 2, 4, 6, 7, 9])), t, .3, .045 + .03*trip, { wet: .5 });
  if (Math.random() < hyper*.6) note(hz(28 + (beat*3)%11), t, .22, .035, { type: "sine", wet: .9 });
  if (s%4 === 2) hiss(t, .05, .05 + .05*trip, 7000, 5000);
}

/* Called every frame: follows the game and schedules the next few beats. */
export function updateSound() {
  if (!ac) return;
  const audible = settings.sound && isLive(), t = ac.currentTime, trip = riseAt(G.dist), hyper = hyperAt(G.dist);
  out.gain.setTargetAtTime(audible ? .75 : 0, t, audible ? .15 : .35);
  filter.frequency.setTargetAtTime((150 + 700*trip + 500*hyper*(1 + Math.sin(G.clock*.7)))*(.35 + .65*G.slow), t, .1);
  const reach = reachAt(G.dist), base = ROOT*8*Math.pow(2, Math.min(1, Math.hypot(G.u, G.v))*.5833);   // up to a fifth
  fold.gain.gain.setTargetAtTime(audible ? Math.min(1, reach*3)*(.012 + .05*clamp(G.turnSpeed/2, 0, 1)) : 0, t, .12);
  fold.voices[0].frequency.setTargetAtTime(base, t, .05);
  fold.voices[1].frequency.setTargetAtTime(base*(1.5 + .07*(1 - G.heat)), t, .05);
  if (!audible) { nextBeat = t + .1; return; }
  if (nextBeat < t) nextBeat = t + .02;
  while (nextBeat < t + .12) {
    playBeat(nextBeat, trip, hyper);
    beat++;
    nextBeat += 60/(92 + 40*clamp(G.dist/(BREAK[1] + 1500), 0, 1))/4;
  }
}

/* Effects */
const effect = (name, fn) => on(name, data => { if (ac && settings.sound && ac.state === "running") fn(ac.currentTime, data); });
effect("pass", (t, close) => { hiss(t, .22, .2, 900, 260); if (close) note(hz(30), t, .35, .12, { wet: .8 }); });
effect("align", t => note(hz(35), t, .5, .07, { type: "sine", wet: .9 }));
effect("hit", t => { hiss(t, .7, .8, 1800, 90); note(150, t, .6, .6, { type: "square", wet: .3, slideTo: 30 }); });
effect("world", (t, world) => { if (!world.jumped) [14, 16, 18, 21, 25].forEach((n, i) => note(hz(n), t + i*.09, 1.4, .1, { wet: .8 })); });

on("start", wake);
on("resume", wake);
on("over", () => { if (ac) ac.resume(); });
on("pause", () => { if (ac) ac.suspend(); });
