export const PLATFORM = 110;
export const WALK = 2.3; // metres per second
export const RUN = 4.6;
export const CHAMBER = 80;
export const clip = (n, min, max) => Math.min(max, Math.max(min, n));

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

export const story = [
  [0, 'SHAFT 13', 'County inspection · July 1994'],
  [10, 'THE INCIDENT', 'The crew hit hot pitch. The county inspector lost his left boot.'],
  [20, 'WITNESS STATEMENT', '“Boot got up and left. Six little legs on it.”'],
  [29, 'SHAFTS 8–12', 'Bricked up by order of the county.'],
  [44, 'SIDE CUT 13', 'Drilled under the seal. Abandoned the same afternoon.'],
  [61, 'THE LAST PRINT', 'One boot print. Six little dents. Straight through the brick.'],
  [74, 'PAYROLL', 'Thirty-two years later, his timecard turned up.'],
  [85, 'THE EARLY SHIFT', 'He still hasn’t punched out.'],
  [100, 'EMPLOYEE ENTRANCE', 'One card left in the rack.'],
];
export function marker(d) {
  return story.findLastIndex(([at]) => d >= at);
}
