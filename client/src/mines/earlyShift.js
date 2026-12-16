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

export const story = [
  [0, 'SHAFT 13', 'July 1994 · Foreman Heeshee Mazode, Jafar and Osama Kash.'],
  [10, 'THE PYRAMID', 'When they broke in, the needle on the energy meter bent against the stop.'],
  [21, 'THE SIGNAL', 'They drilled Shaft 13 straight toward the reading.'],
  [31, 'THE CRACK', 'Blue sky through a crack in the rock. First Acid trickling out.'],
  [43, 'RIGHT OF WAY', 'A bug nursery stood in the way. Moving the eggs would take all afternoon.'],
  [55, 'WORK ORDER', 'Heeshee ordered the dozer through. Jafar and Osama Kash helped.'],
  [66, 'THE CLOCK', 'They built it around the crack to hold the passage open for First Acid.'],
  [76, 'COUNTY INSPECTION', 'August 3, 1994 · They told the inspector it was a wiring problem.'],
  [85, 'THE EARLY SHIFT', 'The inspector went through. The Follower sealed the passage. The inspector died over there.'],
  [97, 'THE NURSERY', 'Dozer tracks through thousands of crushed eggs. They saved one afternoon.'],
  [104, 'FIRST ACID INTAKE', 'A picture of blue sky on the clock. That’s where the First Acid comes from.'],
];
export function marker(d) {
  return story.findLastIndex(([at]) => d >= at);
}
