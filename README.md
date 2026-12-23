# Breakthrough

A one-thumb game where you start as a dot and grow into a tesseract. This branch is a fresh start;
the tunnel game it replaces is on `main`.

| You are | The world | New move | Corners to grow |
|---|---|---|---|
| Dot | Nothing | Tap to start | |
| Line | A line | **Tap** to blink through walls | 2 |
| Square | A flat grid | **Drag** sideways | 4 |
| Cube | A square tunnel | **Swipe up** to flip to the far wall. Drag past an edge to climb | 8 |
| Tesseract | Two tunnels, one inside the other | **Second finger** (or swipe down) to swap them | 16 |

Each move stays for the rest of the run. Striped walls can only be blinked through. Three hits end a
run, and each new dimension gives one back. A run has no words.

On a computer: arrows or A D to move, space to blink, up to flip, down to swap, P or Esc to pause.

## Code

Plain JavaScript modules on a 2D canvas, no build step and no packages.

    python -m http.server 8950 --bind 127.0.0.1

| File | What it does |
|---|---|
| `js/world.js` | How positions work, shared by rules and picture |
| `js/levels.js` | What each dimension puts in your way, and how long it lasts |
| `js/game.js` | The rules. Sends events, never touches the page |
| `js/view.js`, `js/shapes.js` | The picture, and cubes of any number of dimensions |
| `js/input.js`, `js/sound.js` | Gestures and keys; synthesised music and effects |
| `js/main.js`, `js/settings.js` | Menus, frame loop, saved choices |
| `sw.js` | Offline copy |

Add `?dev` to the address to unlock every dimension; keys 1-4 jump, 0 is autopilot, 9 is no damage.

After a change, run `node tests/check.mjs` (needs Node 22 and Chrome). `--shots` saves pictures in
`tests/shots/`. `node tests/icons.mjs` redraws the icons.
