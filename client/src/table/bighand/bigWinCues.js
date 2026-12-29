// Sound cues for the three newer big-pot fold shows, [seconds, sound].
const ramp = (from, n, step, name) => Array.from({ length: n }, (_, i) => [from + i * step, name]);

export const BIG_WIN_CUES = {
  'curb-stomp': [[0.2, 'noir'], [1.7, 'womp'], [2.9, 'step'], [4.4, 'creak'], [5.0, 'bonk'], [5.05, 'boom'], ...ramp(5.4, 6, 0.22, 'tweet'), [6.6, 'boing'], [7.6, 'fanfare']],
  'wall-giant': [[0.2, 'rumble'], [1.0, 'zip'], [2.2, 'zip'], ...ramp(3.4, 4, 0.45, 'boom'), [4.0, 'warhorn'], [5.4, 'boom'], [5.45, 'rumble'], [7.0, 'whoosh'], [7.5, 'clang'], [7.9, 'fanfare']],
  'power-level': [[0.2, 'rumble'], [1.8, 'charge'], [2.0, 'scream'], [3.8, 'beep'], ...ramp(4.3, 9, 0.2, 'beep'), [4.4, 'rumble'], [5.7, 'alarm'], [6.3, 'boom'], [6.35, 'zap'], [7.0, 'fanfare'], [7.8, 'horn']],
  'haunted-hotel': [[0.1, 'drone'], [2.4, 'breath'], [4.2, 'breath'], [5.2, 'ding'], [6.0, 'rumble'], [6.6, 'chips'], [7.4, 'silence'], [7.9, 'sting'], [8.9, 'slide'], [9.6, 'fanfare']],
  'dinner-guest': [[0.2, 'piano'], [1.9, 'cough'], [2.6, 'cough'], [3.3, 'cough'], [3.8, 'pop'], [3.85, 'shriek'], [5.0, 'clang'], ...ramp(5.9, 8, 0.18, 'step'), [7.5, 'fanfare']],
  'should-have-folded': [[0.1, 'static'], [1.0, 'boing'], [1.8, 'boing'], [2.6, 'boing'], [4.2, 'static'], [4.5, 'rumble'], ...ramp(4.6, 6, 0.24, 'step'), [6.0, 'chomp'], [6.6, 'gulp'], [7.4, 'fanfare']],
};
