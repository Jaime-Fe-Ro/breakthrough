/* Menus and the display over the game. */
import { $ } from "./util.js";
import { BREAK, STARTS, WORLDS } from "./config.js";
import { G, endRun, isLive, on, pauseRun, resumeRun, startRun } from "./game.js";
import { best, onComputer, save, saveBest, settings } from "./settings.js";

/* Shows one of the menus, or none during a run. */
function show(id) {
  for (const s of ["home", "options", "over", "paused"]) $(s).hidden = s !== id;
  $("hud").hidden = !isLive();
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
  drawStartLine();
}
const chosen = () => STARTS.find(s => s.id === settings.start) || STARTS[0];
/* Under "Tap to start": where the run begins and the best from there. Empty for someone new. */
function drawStartLine() {
  const { id, name, at } = chosen();
  $("startLine").hidden = !at && !best[id];
  $("startLine").textContent = best[id] ? `${name}, best ${best[id]} m` : `${name}, from ${at} m`;
}
/* Called every frame. A run has no words: a moving ring shows which thumb to use. */
export function updateHud() {
  for (const name of ["steer", "turn"]) $(name + "Hint").classList.toggle("show", isLive() && G.hint === name);
}

function showResult({ depth, close, cheat }) {
  const before = best[settings.start] || 0, record = depth > before && !cheat;
  if (record) saveBest(settings.start, depth);
  const parts = [
    record ? (before ? `You beat ${before} m.` : "That is your first mark.") : `Your best is ${before} m.`,
    close === 1 ? "1 close call." : `${close} close calls.`,
  ];
  const goal = WORLDS.find(w => w.at > depth);
  if (goal && goal.at - depth < 260) parts.push(`${goal.name} was ${goal.at - depth} m away.`);
  $("overTitle").textContent = record && before ? "New best" : depth >= BREAK[1] ? "Back to Earth" : "Run over";
  $("overDepth").textContent = depth;
  $("overLine").textContent = cheat ? "Dev tools changed this run, so it doesn't count towards your best." : parts.join(" ");
  drawStarts(); show("over");
}

on("start", () => { drawLives(); show(null); });
on("pause", () => show("paused"));
on("resume", () => show(null));
on("over", showResult);
on("lives", drawLives);

const play = () => startRun(chosen().at);
$("play").onclick = $("again").onclick = play;
const openSettings = () => { show("options"); $("options").scrollTop = 0; $("closeSettings").focus({ preventScroll: true }); };
const closeSettings = () => { show("home"); $("openSettings").focus(); };
$("openSettings").onclick = openSettings;
$("closeSettings").onclick = closeSettings;
$("toHome").onclick = () => { G.mode = "home"; openSettings(); };
addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("options").hidden) closeSettings();
  else if ((e.key === "Enter" || e.key === " ") && !e.repeat && !$("home").hidden && !e.target.closest?.("button")) { e.preventDefault(); play(); }
});
$("pause").onclick = pauseRun;
$("resume").onclick = resumeRun;
$("quit").onclick = endRun;
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseRun(); });

$("starts").addEventListener("change", e => { save("start", e.target.value); drawStartLine(); });
function drawCalm() { document.body.classList.toggle("calm", settings.calm); }
for (const key of ["sound", "calm"]) {
  $(key).checked = settings[key];
  $(key).onchange = e => { save(key, e.target.checked); drawCalm(); };
}
drawCalm();
if (onComputer) $("tapWord").textContent = "Click to start";
if (onComputer) $("how").textContent = "Arrow keys steer. Later, WASD turns the barriers through the fourth dimension until a gap opens. A mouse works too: drag with the left or right button. P pauses.";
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
