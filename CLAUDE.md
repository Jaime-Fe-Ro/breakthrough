# Breakthrough

@README.md

## What comes next

`js/sections/next.js` holds the plan, and the game shows it. It is the owner's list: do not build
or add steps without being asked. The earlier game, with its wall effects (`js/trip.js`) and barriers
turned through the 4th dimension by a second thumb (`js/shapes.js`), is on the local git branch
`old-game`. Borrow ideas from it, but fit them to the sections.

## Rules that are easy to break

- **Sections only place things.** What the ship can do at each minute is in `js/config.js`, as
  curves that run across sections, so nothing jumps where one section meets the next.
- **There is always a way through.** Whatever a section places must leave room for the ship, with a
  `way` for the autopilot, and time to get there. The check script proves it by playing whole runs.
- **Barrier shapes live in two places.** `shape()` in `js/shaders/barrier.js` draws them and
  `shapeSD()` in `js/shapes.js` decides hits. The check script compares them.
- **The camera lives in two places.** `project()` in `js/shaders/common.js` and `onScreen()` in
  `js/render.js`.
- **The flat start is only in the picture.** Rules and sections treat the tunnel as round. `curl()` in
  `js/config.js` and in `js/shaders/common.js` bends what is drawn, so anything new on the wall must go through it.
- **No words during a run.** Teach with shapes, light, sound and vibration.
- **The come-up starts with nothing.** It is only dodging until the owner asks for more.
- **Jumps are predicted.** `arc()` in `js/flight.js` tells the walls section where a jump goes and
  lands, using the same `leap()` and `fly()` as the game. Change those, not a copy.
- **The square must be fillable.** Lights come one at a time and stop once it is full. Keep them few,
  but with enough to spare that missing some is fine.
- **Things to dodge must stay readable** about a second before contact. Orange, yellow and
  red lamps are danger, white balls are good, and teal is only ramps. Look at `--shots`
  after visual changes.
- **New files go in `FILES` in `sw.js`,** or the game will not work offline.
- **Calmer visuals** (`settings.calm`) must keep reducing motion in any new effect.
  Avoid full-screen flashes for everyone.
- **Saved data:** keep the `bt.` localStorage keys and the section ids, so people keep their best times.
- **Phones first.** The tunnel is a full-screen shader, so cost per pixel matters. Prefer cheap
  maths to extra loops or texture reads.

## Publishing

The repo is public and `main` is the live game, so push only when asked, after the check
script passes. Keep personal details out of files and commits; the repo's own git config
already uses GitHub's noreply address.
