# Breakthrough

@README.md

## Rules that are easy to break

- **Barriers live in two places.** `shape()` and `slab()` in `js/shaders/scene.js` draw them;
  `shapeSD()` and `fields()` in `js/shapes.js` decide hits. Change both the same way, type
  numbers included.
- **A half-turn must invert.** Barriers stay a plain sum weighted by the direction `n`, with no
  extra constant, so `-n` swaps wall and gap exactly.
- **No words during a run.** Teach with shapes, light, sound and vibration.
- **The come-up stays slow.** First-wave wall effects must be barely noticeable. `EFFECTS` in
  `js/trip.js` sets the shader's effect names and order.
- **The ship's second cube goes from inside to out, once.** `outAt()` in `js/config.js` sets it. Around
  halfway it stays nearly level with the first, so the ship looks like one normal cube. In
  hyperspace the ship turns only with the left thumb, never by itself.
- **Shared numbers.** `EYE` in `js/config.js` equals `SHIP_Z` in the scene shader, and
  `THICK` there is `.5` in shader units. `MAX_SEEN` in `js/render.js` matches the shader's
  array sizes and its barrier loop.
- **Barriers must stay passable.** `makePlain()` and `findSolid()` only return barriers with
  room for the ship at some turn the thumb can reach. The check script proves it with the autopilot.
- **Barriers must stay readable.** Keep them dark with a bright rim against the patterns, and
  readable about a second before contact. Look at `--shots` after visual changes.
- **New files go in `FILES` in `sw.js`,** or the game will not work offline.
- **Calmer visuals** (`settings.calm`) must keep reducing motion and echo in any new effect.
  Avoid full-screen flashes for everyone.
- **Saved data:** keep the `bt.` localStorage keys and the start ids (`tube`, `flower`,
  `hyper`) so people keep their best scores.
- **Phones first.** It is a full-screen shader, so cost per pixel matters. Prefer cheap maths
  to extra loops or texture reads.

## Publishing

The repo is public and `main` is the live game, so push only when asked, after the check
script passes. Keep personal details out of files and commits; the repo's own git config
already uses GitHub's noreply address.
