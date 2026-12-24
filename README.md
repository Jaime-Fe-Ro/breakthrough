# Breakthrough

**Play: https://jaime-fe-ro.github.io/breakthrough/**

A single-player tunnel game for phone and computer, in sections:

| From | Section | What happens |
|---|---|---|
| 0:00 | **Road** | A flat square slides side to side on a flat road and dodges cones, drums and blocks. The level slowly curls up into a tunnel. At about 1:00 there is an acid tab on the road. The road goes on until it is taken |
| 2:00 | **Walls** | The ship climbs higher and higher, until it can go all the way round, and turns into a cube. Ramps throw it over what is in the way: first from the middle of the road, where most can be driven round, then from the sides. It falls back each time, but slower and easier to steer |
| 4:30 | **Takeoff** | A ring of ramps, and this time it does not fall. It flies through barriers |
| 5:30 | **Come-up** | A minute and a half of only dodging |
| 7:00 | **What comes next** | Not built yet. The run ends and the game lists the next steps, also in Settings |

Balls of light fill the square. It has to be full by takeoff, or the mission has failed; it flickers
red when time is short. The road runs up the walls as far as the ship can go. Three hits end a run, and each
new section gives one back. A run has no words.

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
| `js/config.js` | Tuning by the minute: when sections start, speed, how high the ship can climb, how hard it falls |
| `js/flight.js` | How the ship moves after a ramp |
| `js/things.js` | What sections can place: rows of blocks, ramps, lights, the tab, barriers |
| `js/shapes.js` | The shapes of barriers, and finding ones that can be passed |
| `js/game.js` | The rules: movement, hits, moving through sections. Sends events, never touches the page |
| `js/render.js`, `js/shaders/` | The picture. One shader for each kind of thing |
| `js/sound.js` | Synthesised music and effects |
| `js/input.js` | Touch, mouse and keyboard |
| `js/ui.js`, `js/dev.js` | Menus and display, dev panel |
| `js/settings.js` | Saved choices and best times, dev switches |
| `js/main.js` | Start-up, frame loop, vibration |
| `sw.js` | Offline copy |

**To add a section,** copy one in `js/sections/`, put it before `next.js` in `index.js`, and add its
minute to `config.js`, moving `END` to where it ends. The menus, dev panel and saved times follow by themselves.

After a change, run `node tests/check.mjs` (needs Node 22 and Chrome). Add `--shots` to
save a picture of each section in `tests/shots/`. In the game, **Dev tools** in
Settings can skip sections, freeze, or let the autopilot play.

Pushing to `main` updates the live game a minute or two later.

The fonts, Climate Crisis and Overpass, are under the SIL Open Font License (see `fonts/`).
