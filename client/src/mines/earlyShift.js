export const PLATFORM = 110;
export const WALK = 2.3; // metres per second
export const RUN = 4.6;
export const CHAMBER = 80;
export const clip = (n, min, max) => Math.min(max, Math.max(min, n));

// The cart can reverse before the portal takes over. Keep the sliding
// doors and their sound on the same clock as the light inside the bore.
export const cartCharge = distance => clip((distance - 75) / 36, 0, 1);
export const doorOpening = charge => clip(charge * 1.6, 0, 1);

// Track station in metres, looking down -Z. The two bends hide the
// machinery until the last timber brace. Everything beyond it is level.
export function track(d) {
  const station = clip(d, 0, CHAMBER);
  const angle = station * Math.PI / 20;
  return {
    x: 3 * (1 - Math.cos(angle)), y: (CHAMBER - station) * 0.085, z: -d,
    yaw: -Math.atan(3 * Math.PI / 20 * Math.sin(angle)),
  };
}

// The missing poster is just before the final bend. The first crushed
// clutches lie beside the rails at 94 m, just short of the nursery sign.
export const story = [
  [0, 'SHAFT 13', 'July 1994 · “Drill toward the signal.”'],
  [29, 'SURVEY LOG', '“I saw blue sky through a crack in the rock.”'],
  [45, 'WORK ORDER', '“Clear the site today.” — Heeshee Mazode'],
  [72, 'MISSING · BADGE 013', 'County Inspector · Last seen August 3, 1994'],
  [95, 'THE NURSERY', 'Crushed eggshells in the dozer tracks.'],
  [104, 'FIRST ACID INTAKE', 'Leave the clock running. It holds the passage open.'],
];
export function marker(d) {
  return story.findLastIndex(([at]) => d >= at);
}
