/* Where the game is built up to. It has no fill, so the run ends here and the game shows these steps.
   They are also under "What comes next" in Settings. When one is built, take it off the list.
   To build a section: add its file, put it before this one in index.js, and move END in config.js. */
import { END } from "../config.js";
export default {
  id: "next", name: "What comes next", from: END,
  steps: [
    ["Visual effects", "The come-up starts to show. Hopefully many different effects."],
    ["More layers", "More sections after the come-up."],
    ["Two fingers", "One finger steers, the other moves through dimensions, much like the earlier game."],
  ],
};
