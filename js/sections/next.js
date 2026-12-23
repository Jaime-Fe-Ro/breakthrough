/* Where the game is built up to. It has no fill, so the run ends here and the game shows these steps.
   They are also under "What comes next" in Settings. When one is built, take it off the list.
   To build a section: add its file, put it before this one in index.js, and move from to where it ends. */
export default {
  id: "next", name: "What comes next", from: 10,
  steps: [
    ["Visual effects", "The come-up starts to show, from minute 10. Hopefully many different effects."],
    ["More layers", "More sections after the come-up."],
    ["Two fingers", "One finger steers, the other moves through dimensions, much like the earlier game."],
  ],
};
