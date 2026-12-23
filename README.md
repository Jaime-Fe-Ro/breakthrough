# Breakthrough

**Play: https://jaime-fe-ro.github.io/breakthrough/**

A single-player tunnel game for phone and computer. A concrete road tunnel slowly turns
into a psychedelic one, then unrolls onto the screen and becomes hyperspace, where
barriers have two slices in the fourth dimension and you phase between them.

Contains fast motion and shifting, high-contrast patterns.

| | Phone | Computer |
|---|---|---|
| Steer | Drag anywhere | Arrow keys, WASD or mouse drag |
| Phase (hyperspace) | Tap, or a second finger | Space or click |
| Pause | Pause button | P or Esc |

**Install it:** on Android or a computer, use Chrome and press "Install as an app". On
iPhone, open it in Safari, then Share, Add to Home Screen. After one visit it works offline.
Best scores and settings stay on each device.

## Code

Plain JavaScript modules, no build step and no packages. To run it locally:

    python -m http.server 8950 --bind 127.0.0.1

| File | What it does |
|---|---|
| `js/config.js` | Tuning: speed, spacing, difficulty, where stages begin |
| `js/shapes.js` | Barrier shapes and how tight they get |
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
save a picture of each stage in `tests/shots/`. In the game, **Dev tools** on the start
screen can skip stages, freeze, or let the autopilot play.

Pushing to `main` updates the live game a minute or two later.

The fonts, Climate Crisis and Overpass, are under the SIL Open Font License (see `fonts/`).
