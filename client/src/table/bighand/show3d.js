// The 3D half of the big-pot show. Loaded on demand so three.js only downloads when there is a show to watch.
import { makeStage } from './engine3d.js';
import { stageProfile } from './glPolicy.js';
import { actor } from './actors.js';
import { SHOWS } from './scenes3d.js';
import { FOLD_SHOWS } from './foldScenes.js';
import { BIG_WIN_SHOWS } from './bigWinScenes.js';
import { FOLD_REGRET_SHOWS } from './foldRegretScene.js';
import { SPLIT_SHOWS } from './splitScenes.js';

/** How many faces fit on stage; the footer still names everyone. */
const ON_STAGE = { winners: 3, losers: 5 };

function mountShow(host, { sceneId, winners, losers, pot, family, still = false, safe = false, onLost = null }) {
  const stage = makeStage(host, { safe, onLost: null });
  try {
    stage.resize();
    stage.family = family; stage.pot = pot; stage.still = still;
    stage.win = winners.slice(0, ON_STAGE.winners).map((p) => actor(stage.scene, p, { win: true }));
    stage.lose = losers.slice(0, ON_STAGE.losers).map((p) => actor(stage.scene, p));
    const frame = (SHOWS[sceneId] || FOLD_SHOWS[sceneId] || BIG_WIN_SHOWS[sceneId] || FOLD_REGRET_SHOWS[sceneId] || SPLIT_SHOWS[sceneId])(stage);
    stage.adaptMaterials();
    // Warm-up render forces shader compile, texture upload, and FBO allocation while we can still retry safely.
    const init = frame(0);
    if (still && init?.still != null) frame(init.still);
    stage.render();
    const sized = (host.clientWidth || 0) > 0 && (host.clientHeight || 0) > 0;
    if (!stage.isHealthy(sized)) throw new Error('WebGL stage unhealthy after warm-up');
    stage.onLost = onLost;
    let last = 0;
    return {
      stage,
      mode: stage.profile.safe ? 'webgl-safe' : 'webgl',
      isHealthy: () => stage.isHealthy(false),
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

/**
 * winners/losers: [{name, img, color}]. Throws if WebGL is unavailable (the caller shows a still card instead).
 * Returns {frame(t), isHealthy(), mode, dispose()}. Retries once in safe WebGL mode if the default profile fails.
 */
export function createShow(host, opts) {
  try {
    return mountShow(host, { ...opts, safe: false });
  } catch (err) {
    host.replaceChildren?.();
    if (!stageProfile().safe) {
      console.warn('big-pot show: retrying in safe WebGL mode', err);
      return mountShow(host, { ...opts, safe: true });
    }
    throw err;
  }
}
