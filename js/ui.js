/* Menus and the display over the game. */
import { $ } from "./util.js";
import { BREAK, STARTS, WORLDS } from "./config.js";
import { G, endRun, isLive, on, pauseRun, resumeRun, startRun } from "./game.js";
import { best, onComputer, save, saveBest, settings } from "./settings.js";

const HINTS = onComputer
  ? { steer: "Arrow keys, WASD or drag to steer", phase: "No gap in this slice. Press space to phase" }
  : { steer: "Drag anywhere to steer", phase: "No gap in this slice. Tap to phase" };

/* Shows one of the menus, or none during a run. */
function show(id) {
  for (const s of ["home", "over", "paused"]) $(s).hidden = s !== id;
  $("hud").hidden = !isLive();
}
function toast(text) {
  const t = $("toast");
  t.textContent = text; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
}
function drawLives() {
  [...$("lives").children].forEach((el, i) => el.classList.toggle("gone", i >= G.lives));
  $("lives").setAttribute("aria-label", Math.max(0, G.lives) + " hits left");
}
function drawStarts() {
  $("starts").innerHTML = STARTS.map(({ id, name, at }) => `
    <label>
      <input type="radio" name="start" id="start-${id}" value="${id}" ${id === settings.start ? "checked" : ""}>
      <span>${name}<b>${best[id] ? `Best ${best[id]} m` : `From ${at} m`}</b></span>
    </label>`).join("");
}
/* Called every frame. */
export function updateHud() {
  if (!isLive()) return;
  $("depth").textContent = Math.floor(G.dist);
  $("hint").classList.toggle("show", !!G.hint);
  if (G.hint) $("hint").textContent = HINTS[G.hint];
}

function showResult({ depth, close, cheat }) {
  const before = best[settings.start] || 0, record = depth > before && !cheat;
  if (record) saveBest(settings.start, depth);
  const parts = [
    record ? (before ? `You beat ${before} m.` : "That is your first mark.") : `Your best is ${before} m.`,
    close === 1 ? "1 close call." : `${close} close calls.`,
  ];
  const goal = WORLDS.find(w => w.at > depth);
  if (goal && goal.at - depth < 260) parts.push(`${goal.name.replace("\u00ad", "")} was ${goal.at - depth} m away.`);
  $("overTitle").textContent = record && before ? "New best" : depth >= BREAK[1] ? "Back to Earth" : "Run over";
  $("overDepth").textContent = depth;
  $("overLine").textContent = cheat ? "Dev tools changed this run, so it doesn't count towards your best." : parts.join(" ");
  $("toast").classList.remove("show"); $("hint").classList.remove("show");
  drawStarts(); show("over");
}

on("start", () => { drawLives(); show(null); toast(WORLDS[G.world].name); });
on("pause", () => show("paused"));
on("resume", () => show(null));
on("over", showResult);
on("lives", drawLives);
on("world", world => toast(world.name));

const play = () => startRun((STARTS.find(s => s.id === settings.start) || STARTS[0]).at);
$("play").onclick = $("again").onclick = play;
$("toHome").onclick = () => { G.mode = "home"; show("home"); };
$("pause").onclick = pauseRun;
$("resume").onclick = resumeRun;
$("quit").onclick = endRun;
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseRun(); });

$("starts").addEventListener("change", e => save("start", e.target.value));
for (const key of ["sound", "calm"]) {
  $(key).checked = settings[key];
  $(key).onchange = e => save(key, e.target.checked);
}
if (onComputer) $("how").textContent = "Steer through the gaps with the arrow keys, WASD or a mouse drag. Space or a click phases, P pauses.";
drawStarts();

/* Installing as an app, where the browser offers it. */
let installer = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; $("install").hidden = false; });
addEventListener("appinstalled", () => { $("install").hidden = true; });
$("install").onclick = async () => {
  if (!installer) return;
  installer.prompt(); await installer.userChoice;
  installer = null; $("install").hidden = true;
};
