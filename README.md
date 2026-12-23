# Breakthrough

**Play: https://jaime-fe-ro.github.io/breakthrough/**

A single-player tunnel game for phone and computer. A concrete road tunnel turns
into a psychedelic one over about twelve minutes, in slowly rising waves, then unrolls onto the
screen and becomes hyperspace. The wall effects are things people see on psychedelics, in a
different mix each run.

Your ship is a flat square for the first three minutes, then becomes a cube. A second cube appears
inside it and grows outward. Halfway to the breakthrough the two are nearly level and stick there,
looking like one normal cube, before the second passes outside. In hyperspace only your left thumb
turns the ship, through the 4th dimension and in step with the barriers.

Barriers are slices of 4D solids. Your left thumb turns the slice, which reshapes them, and a
full half-turn swaps wall and gap. Each barrier has its own best turn: its rim warms from blue to
orange as you get closer, and a spark by the ship shows which way to go. A run has no words.

Contains fast motion and shifting, high-contrast patterns.

| | Phone | Computer |
|---|---|---|
| Steer | Drag on the right side | Arrow keys, or left mouse button |
| Turn through the 4th dimension (from about 6:30) | Drag on the left side | WASD, or right mouse button |
| Pause | Pause button | P or Esc |

**Install it:** on Android or a computer, use Chrome and press "Install as an app". On
iPhone, open it in Safari, then Share, Add to Home Screen. After one visit it works offline.
Best scores and settings stay on each device.

## Code

Plain JavaScript modules, no build step and no packages. To run it locally:

    python -m http.server 8950 --bind 127.0.0.1

| File | What it does |
|---|---|
| `js/config.js` | Tuning: speed, spacing, difficulty, and a timeline in minutes for the waves, ship and stages |
| `js/shapes.js` | Barriers as 4D solids, and finding ones that can be passed |
| `js/trip.js` | The wall effects, and which ones each run gets |
| `js/game.js` | The rules: movement, barriers, hits, stages. Sends events, never touches the page |
| `js/shaders/scene.js` | The picture: tunnel, patterns, colours, barriers, ship |
| `js/shaders/post.js` | Finishing pass: colour split, hit tint, vignette, grain |
| `js/render.js` | Turns the game's state into the shaders' numbers |
| `js/sound.js` | Synthesised music and effects |
| `js/input.js` | Touch, mouse and keyboard |
| `js/ui.js`, `js/dev.js` | Menus and display, dev panel |
| `js/settings.js` | Saved choices and best scores, dev switches |
| `js/main.js` | Start-up, frame loop, vibration |
| `sw.js` | Offline copy |

After a change, run `node tests/check.mjs` (needs Node 22 and Chrome). Add `--shots` to
save a picture of each stage in `tests/shots/`. In the game, **Dev tools** in
Settings can skip stages, freeze, or let the autopilot play.

Pushing to `main` updates the live game a minute or two later.

The fonts, Climate Crisis and Overpass, are under the SIL Open Font License (see `fonts/`).
