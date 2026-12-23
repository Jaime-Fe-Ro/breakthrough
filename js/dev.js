/* The dev panel: skip, freeze, or let the game play itself. Runs it helps never count as a best. */
import { $ } from "./util.js";
import { WORLDS, speedAt } from "./config.js";
import { G, jump, on } from "./game.js";
import { DEV_OFF, dev, save, settings } from "./settings.js";
import { size } from "./render.js";

const SWITCHES = [["devSafe", "safe"], ["devAuto", "auto"], ["devClear", "clear"]];
let open = true;

function draw() {
  $("devBtn").hidden = !settings.dev;
  $("devBtn").setAttribute("aria-expanded", open);
  $("dev").hidden = !(settings.dev && open && G.mode === "play");
  for (const [id, key] of SWITCHES) $(id).setAttribute("aria-pressed", dev[key]);
  for (const b of $("devSpeed").children) b.setAttribute("aria-pressed", +b.dataset.speed === dev.speed);
  $("devSens").value = settings.sens;
  $("devSensOut").textContent = settings.sens.toFixed(2) + "×";
}
for (const event of ["start", "pause", "resume", "over"]) on(event, draw);

$("devOn").checked = settings.dev;
$("devOn").onchange = e => { save("dev", e.target.checked); if (!settings.dev) Object.assign(dev, DEV_OFF); draw(); };
$("devBtn").onclick = () => { open = !open; draw(); };
$("devNext").onclick = () => jump(WORLDS[Math.min(G.world + 1, WORLDS.length - 1)].at);
$("devPrev").onclick = () => {
  const intoStage = G.dist - WORLDS[G.world].at > 60;   // first press goes back to the start of this stage
  jump(WORLDS[Math.max(0, intoStage ? G.world : G.world - 1)].at);
};
$("devDepth").oninput = e => jump(+e.target.value);
$("devSpeed").onclick = e => { const b = e.target.closest("button"); if (b) { dev.speed = +b.dataset.speed; draw(); } };
for (const [id, key] of SWITCHES) $(id).onclick = () => { dev[key] = !dev[key]; draw(); };
$("devSens").oninput = e => { save("sens", +e.target.value); draw(); };
draw();

/* Called every frame with its length in ms. */
let time = 0, frames = 0;
export function updateDev(ms) {
  time += ms; frames++;
  if (time < 400) return;
  if (!$("dev").hidden) {
    $("devStat").textContent = `${Math.round(1000*frames/time)} fps, drawing ${size.w} × ${size.h}, ${(speedAt(G.dist)*dev.speed*G.slow).toFixed(1)} m/s`;
    $("devDepth").value = G.dist;
    $("devDepthOut").textContent = Math.floor(G.dist) + " m";
  }
  time = frames = 0;
}
