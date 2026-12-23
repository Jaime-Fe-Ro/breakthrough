# Breakthrough

@README.md

## Rules that are easy to break

- **Shapes live in two places.** `shape()` in `js/shaders/scene.js` draws a barrier and
  `shapeSD()` in `js/shapes.js` decides hits. Change both the same way, type numbers included.
- **Shared numbers.** `EYE` in `js/config.js` equals `SHIP_Z` in the scene shader, and
  `THICK` there is `.5` in shader units. `MAX_SEEN` in `js/render.js` matches the shader's
  array sizes and its barrier loop.
- **Barriers must stay passable.** `makeShape()` only returns shapes with room for the ship,
  and in hyperspace at least one slice is open. The check script proves it with the autopilot.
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
