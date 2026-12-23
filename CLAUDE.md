# Breakthrough

@README.md

## Rules that are easy to break

- **One dimension, one new move**, and every earlier move keeps working.
- **There is always a way through.** `levels.js` picks where the ship can be first, then blocks
  around it. The check script proves it by playing whole runs.
- **The look is angular.** Black, thin straight lines, flat fills. No curves, glows or fog.
- **Red-orange means danger**, white is you and what you collect. Each dimension has its own line colour.
- **No words during a run.** Teach with shapes, gestures, sound and vibration.
- **Every screen position goes through `place()`** in `js/view.js`, so growing a dimension stays smooth.
- **Calmer visuals** (`settings.calm`) must keep reducing motion. No full-screen flashes.
- **Saved data** uses `bt.d.` keys, apart from the first game's.
- **New files go in `FILES` in `sw.js`,** or the game will not work offline.
- **Phones first.**

## Publishing

The repo is public and `main` is the live game, so push only when asked, after the check script
passes. Keep personal details out of files and commits.
