// Small taps on phones that can vibrate (Android Chrome; iPhones ignore it). Never throws, never queues up.
const PATTERN = {
  press: 8,          // FUEGO goes down
  tick: 5,           // power passes 25 / 50 / 75 %
  full: 22,          // full power
  fire: [0, 28],     // away it goes
  cancel: [10, 50, 10],
  clock: 6,          // each of the last five seconds of your go
  turn: [14, 70, 14], // your go starts
  step: 4,           // walk / aim / weapon taps
};
const can = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export function buzz(kind) {
  if (!can()) return;
  try { navigator.vibrate(PATTERN[kind] ?? 6); } catch { /* not allowed yet (no tap so far) */ }
}
