// The 3D half of the big-pot show. Loaded on demand so three.js only downloads when there is a show to watch.
import { makeStage } from './engine3d.js';
import { actor } from './actors.js';
import { SHOWS } from './scenes3d.js';
import { FOLD_SHOWS } from './foldScenes.js';

/** How many faces fit on stage; the footer still names everyone. */
const ON_STAGE = { winners: 3, losers: 5 };

/**
 * winners/losers: [{name, img, color}]. Throws if WebGL is unavailable (the caller shows a still card instead).
 * Returns {frame(t), dispose()}. frame draws the moment t seconds in and says what the HTML layer should add.
 */
export function createShow(host, { sceneId, winners, losers, pot, family, still = false }) {
  const stage = makeStage(host);
  try {
    stage.resize();
    stage.family = family; stage.pot = pot; stage.still = still;
    stage.win = winners.slice(0, ON_STAGE.winners).map((p) => actor(stage.scene, p, { win: true }));
    stage.lose = losers.slice(0, ON_STAGE.losers).map((p) => actor(stage.scene, p));
    const frame = (SHOWS[sceneId] || FOLD_SHOWS[sceneId])(stage);
    let last = 0;
    return {
      stage,
      frame(t) {
        stage.resize();
        last = t;
        const out = frame(t);
        stage.render();
        return out;
      },
      /** Reduced motion: one hero frame for the whole show. */
      stillFrame() {
        stage.resize();
        const { still: at } = frame(last);
        frame(at);
        stage.render();
      },
      dispose: () => stage.dispose(),
    };
  } catch (e) {
    stage.dispose();
    throw e;
  }
}
