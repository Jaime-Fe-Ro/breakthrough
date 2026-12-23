# Breakthrough

**Play: https://jaime-fe-ro.github.io/breakthrough/**

A single-player tunnel game for phone and computer, in sections:

| From | Section | What happens |
|---|---|---|
| 0:00 | **Road** | A flat square slides side to side and dodges cones, drums and blocks. The walls begin to open near the end |
| 3:00 | **Walls** | The ship climbs higher and higher, until it can go all the way round. The road fills up and lights lead upward. Climbing turns the square into a cube |
| 7:00 | **Takeoff** | The cube leaves the wall and flies through barriers. Catching the key brings the door to the next section |
| 8:00 | **Come-up** | Two minutes of only dodging |
| 10:00 | **What comes next** | Not built yet. The run ends and the game lists the next steps, also in Settings |

Studs on the wall mark how high the ship can go. Three hits end a run; each new section, and every
ten lights, gives one back. A run has no words.

Contains fast motion and high-contrast patterns.

**Controls:** drag anywhere on a phone. On a computer, use the arrow keys, WASD, or drag with the
mouse; P or Esc pauses.

**Install it:** on Android or a computer, use Chrome and press "Install as an app". On
iPhone, open it in Safari, then Share, Add to Home Screen. After one visit it works offline.
Best times and settings stay on each device.

## Code

Plain JavaScript modules, no build step and no packages. To run it locally:

    python -m http.server 8950 --bind 127.0.0.1

| File | What it does |
|---|---|
| `js/sections/` | One file per section: what it puts in the tunnel, and when. `index.js` sets the order |
| `js/config.js` | Tuning by the minute: speed, how high the ship can climb, when it can fly |
| `js/things.js` | What sections can place: rows of blocks, lights, the key, barriers, the door |
| `js/shapes.js` | The shapes of barriers, and finding ones that can be passed |
| `js/game.js` | The rules: movement, hits, moving through sections. Sends events, never touches the page |
| `js/render.js`, `js/shaders/` | The picture. One shader for each kind of thing |
| `js/sound.js` | Synthesised music and effects |
| `js/input.js` | Touch, mouse and keyboard |
| `js/ui.js`, `js/dev.js` | Menus and display, dev panel |
| `js/settings.js` | Saved choices and best times, dev switches |
| `js/main.js` | Start-up, frame loop, vibration |
| `sw.js` | Offline copy |

**To add a section,** copy one in `js/sections/`, put it before `next.js` in `index.js`, and move the
minute in `next.js` to where the new one ends. The menus, dev panel and saved times follow by themselves.

After a change, run `node tests/check.mjs` (needs Node 22 and Chrome). Add `--shots` to
save a picture of each section in `tests/shots/`. In the game, **Dev tools** in
Settings can skip sections, freeze, or let the autopilot play.

Pushing to `main` updates the live game a minute or two later.

The fonts, Climate Crisis and Overpass, are under the SIL Open Font License (see `fonts/`).
