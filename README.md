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

The game is all in `index.html`, with no build step. The fragment shader `sceneFS` draws
the whole scene; the script below it runs the game. To run it locally:

    python -m http.server 8950 --bind 127.0.0.1

- Difficulty and pacing: the "Tuning" block (`speedAt`, `intervalAt`, `TRIP`, `BREAK`, `WORLDS`).
- Barrier shapes exist twice: `shape()` in the shader and `shapeSD()` in the script.
  Change both together, or what you see will not match what you hit.
- Tick **Dev tools** on the start screen to skip stages, freeze, or let the autopilot play.
- Pushing to `main` updates the live game a minute or two later.

The fonts, Climate Crisis and Overpass, are under the SIL Open Font License (see `fonts/`).
