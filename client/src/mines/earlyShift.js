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
  [10, 'THE INCIDENT', 'The crew hit hot pitch. The county inspector went down to check the wiring.'],
  [20, 'WITNESS STATEMENT', '“I watched him get in the lift. Then he asked me who got in the lift.”'],
  [29, 'SHAFTS 8–12', 'Bricked up by order of the county.'],
  [44, 'SIDE CUT 13', 'Drilled under the seal. Abandoned the same afternoon.'],
  [61, 'NIGHT CREW', 'They heard his pencil scratching on the other side of the brick.'],
  [74, 'PAYROLL', 'Thirty-two years later, his timecard turned up.'],
  [85, 'THE EARLY SHIFT', 'He still hasn’t punched out.'],
  [97, 'THE NURSERY', 'Thousands of eggs went cold. Not one hatched.'],
  [104, 'FIRST ACID INTAKE', 'One timecard left. Someone drew a patch of blue sky on the back.'],
];
export function marker(d) {
  return story.findLastIndex(([at]) => d >= at);
}
