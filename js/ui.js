/* Menus and the display over the game. */
import { $, clock } from "./util.js";
import { END, FULL } from "./config.js";
import { G, endRun, isLive, on, pauseRun, resumeRun, startRun } from "./game.js";
import { BUILT, SECTIONS, sectionAt } from "./sections/index.js";
import { best, onComputer, save, saveBest, settings } from "./settings.js";

/* Shows one of the menus, or none during a run. */
function show(id) {
  for (const s of ["home", "options", "over", "paused", "next"]) $(s).hidden = s !== id;
  $("hud").hidden = !isLive();
}
function drawLives() {
  [...$("lives").children].forEach((el, i) => el.classList.toggle("gone", i >= G.lives));
  $("lives").setAttribute("aria-label", Math.max(0, G.lives) + " hits left");
}
const chosen = () => BUILT.find(s => s.id === settings.start) ?? BUILT[0];
function drawStarts() {
  $("starts").innerHTML = BUILT.map(({ id, name, from }) => `
    <label>
      <input type="radio" name="start" id="start-${id}" value="${id}" ${id === chosen().id ? "checked" : ""}>
      <span>${name}<b>${best[id] ? `Best ${clock(best[id])}` : `From ${clock(from)}`}</b></span>
    </label>`).join("");
  drawStartLine();
}
/* Under "Tap to start": where the run begins and the best from there. Empty for someone new. */
function drawStartLine() {
  const { id, name, from } = chosen();
  $("startLine").hidden = !from && !best[id];
  $("startLine").textContent = best[id] ? `${name}, best ${clock(best[id])}` : `${name}, from ${clock(from)}`;
}
/* Called every frame. A run has no words: a moving ring shows how to steer. */
export function updateHud() { $("steerHint").classList.toggle("show", G.hint); }

function showResult({ minute, finished, failed, close, lights, cheat, section }) {
  const { id } = chosen(), before = best[id] ?? 0, record = minute > before && !cheat;
  if (record) saveBest(id, minute);
  drawStarts();
  if (finished) return showNext("You reached the end of what is built so far.");
  const upcoming = SECTIONS.find(s => s.from > minute), away = Math.ceil((upcoming.from - minute)*60);
  const why = `The square has to be full by takeoff. You caught ${lights} of ${FULL} lights.`;
  const parts = [
    failed ? why : lights < FULL ? `${lights} of ${FULL} lights.` : "",
    record ? (before ? `You beat ${clock(before)}.` : "") : `Your best is ${clock(before)}.`,
    close ? `${close} close ${close === 1 ? "call" : "calls"}.` : "",
    away < 30 && !failed ? `${upcoming.name} was ${away} s away.` : "",
  ];
  $("overTitle").textContent = failed ? "Mission failed" : record && before ? "New best" : "Run over";
  $("overTime").textContent = clock(minute);
  $("overSection").textContent = section.name;
  $("overLine").textContent = cheat ? (failed ? why + " " : "") + "Dev tools changed this run, so it doesn't count towards your best." : parts.filter(Boolean).join(" ");
  show("over");
}
/* The plan for the part that is not built yet, from sections/next.js. */
function showNext(line) {
  const { name, steps } = sectionAt(END);
  $("nextTitle").textContent = name;
  $("nextLine").textContent = line;
  $("nextSteps").innerHTML = steps.map(([title, text]) => `<li><b>${title}</b>${text}</li>`).join("");
  show("next");
  $("next").scrollTop = 0;
}

on("start", () => { drawLives(); show(null); });
on("pause", () => show("paused"));
on("resume", () => show(null));
on("over", showResult);
on("lives", drawLives);

const play = () => startRun(chosen().from);
$("play").onclick = $("again").onclick = play;
const openSettings = () => { show("options"); $("options").scrollTop = 0; $("closeSettings").focus({ preventScroll: true }); };
const closeSettings = () => { show("home"); $("openSettings").focus(); };
$("openSettings").onclick = openSettings;
$("closeSettings").onclick = closeSettings;
$("toHome").onclick = () => { G.mode = "home"; openSettings(); };
$("openNext").onclick = () => showNext(`The game is built up to ${clock(END)}. After that:`);
$("closeNext").onclick = () => { G.mode = "home"; show("home"); };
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
if (onComputer) {
  $("tapWord").textContent = "Click to start";
  $("how").textContent = "Steer with the arrow keys, WASD, or by dragging with the mouse. P pauses.";
}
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
