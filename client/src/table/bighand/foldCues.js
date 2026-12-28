// Sound cues for the three big-pot fold shows, [seconds, sound]. Kept apart from the showdown cues in cues.js.
const ramp = (from, n, step, name) => Array.from({ length: n }, (_, i) => [from + i * step, name]);

export const FOLD_CUES = {
  'french-retreat': [[0.3, 'accordion'], [1.2, 'bugle'], [2.0, 'womp'], ...ramp(2.4, 9, 0.38, 'step'), [4.2, 'whoosh'], [4.6, 'clang'], [5.9, 'accordion'], [6.4, 'fanfare']],
  'orc-flight': [[0.2, 'rumble'], [1.3, 'warhorn'], [1.9, 'boom'], ...ramp(2.2, 12, 0.3, 'step'), [3.0, 'clang'], [3.6, 'clang'], [5.7, 'warhorn'], [6.2, 'fanfare']],
  'saloon-getaway': [[0.2, 'piano'], [1.6, 'whoosh'], [1.9, 'doors'], [3.0, 'doors'], [3.9, 'boing'], [4.2, 'neigh'], ...ramp(4.4, 8, 0.26, 'gallop'), [5.8, 'piano'], [6.4, 'fanfare']],
};
