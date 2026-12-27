// Sound cues per show, [seconds, sound]. Plain data, so the table page can play them without loading three.js.
const ramp = (from, n, step, name) => Array.from({ length: n }, (_, i) => [from + i * step, name]);

export const CUES = {
  'spartan-teabag': [[0.35, 'drop'], [1.45, 'boom'], [1.55, 'whoosh'], [2.6, 'horn'], ...ramp(2.9, 16, 0.278, 'squish'), [5.3, 'fanfare']],
  'chair-drop': [[0.2, 'choir'], [1.6, 'whoosh'], [2.95, 'clang'], [3.0, 'boom'], [3.65, 'boing'], [4.6, 'womp'], [5.3, 'horn']],
  'pack-watch': [[0.3, 'womp'], ...ramp(0.8, 4, 0.2, 'boing'), [2.9, 'boom'], [2.92, 'clang'], [3.3, 'fanfare'], [4.4, 'bass'], [5.6, 'horn']],
  'sun-catapult': [[0.3, 'creak'], [1.8, 'boing'], [1.95, 'whoosh'], [2.6, 'drop'], [4.5, 'boom'], [4.6, 'firework'], [5.2, 'fanfare']],
  'gavel-smash': [[0.3, 'organ'], [1.4, 'creak'], [2.45, 'clang'], [2.46, 'boom'], [2.9, 'womp'], [4.7, 'clang'], [4.71, 'boom'], [5.8, 'horn']],
  'ufo-abduct': [[0.1, 'theremin'], [1.4, 'zap'], [1.9, 'theremin'], [3.4, 'theremin'], [4.9, 'drop'], [5.55, 'boom'], [5.7, 'fanfare'], [6.3, 'whoosh']],
  'legendary-teabag': [[0.2, 'drop'], [1.4, 'drop'], [2.7, 'boom'], [2.75, 'rumble'], [3.9, 'choir'], [5.5, 'charge'], [6.55, 'whoosh'], [6.6, 'boom'], [7.0, 'boing'], [7.8, 'horn'], ...ramp(8, 15, 0.278, 'squish'), [9.6, 'choir'], [12.4, 'fanfare'], ...ramp(12.5, 6, 0.3, 'firework')],
  'orbital-laser': [[0.5, 'whoosh'], [1.9, 'creak'], [3.0, 'clang'], [3.6, 'choir'], [3.9, 'charge'], [5.6, 'laser'], [6.7, 'alarm'], [7.3, 'boom'], [7.35, 'rumble'], [8.4, 'fanfare'], [10.3, 'scratch'], [11.0, 'bass'], [12.4, 'horn']],
  'monster-truck': [[0.3, 'rev'], [1.3, 'rev'], [2.4, 'rev'], [3.4, 'boom'], [3.45, 'squish'], [4.6, 'horn'], ...ramp(6.2, 3, 0.4, 'beep'), [7.6, 'bass'], [7.65, 'squish'], [9.6, 'rev'], [10.2, 'fanfare'], [11.5, 'horn']],
  'tpose-ascension': [[0.2, 'rumble'], [2.0, 'choir'], [3.6, 'choir'], [5.0, 'bass'], [5.1, 'drop'], [6.0, 'womp'], [7.2, 'whoosh'], [8.9, 'choir'], [10.45, 'boom'], [10.6, 'fanfare'], [11.6, 'horn']],
};
