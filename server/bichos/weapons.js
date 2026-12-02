// The Bichos armoury. Parody names, original everything. `ammo` -1 is unlimited. `charge`: hold to power up.
// `fuse`: pick 1-5 seconds. `target`: tap a spot on the map. `aim`: uses the crosshair.
export const WEAPONS = [
  { id: 'bugzooka', name: 'Bugzooka', icon: '🚀', ammo: -1, charge: true, aim: true, wind: true, line: 'Rides the wind. Boom on contact.' },
  { id: 'granada', name: 'Granada', icon: '💣', ammo: -1, charge: true, aim: true, fuse: true, line: 'Bounces, then boom.' },
  { id: 'pinata', name: 'Piñata Bomb', icon: '🪅', ammo: 3, charge: true, aim: true, fuse: true, line: 'Pops into five candy bombs.' },
  { id: 'platano', name: 'Plátano Bomba', icon: '🍌', ammo: 1, charge: true, aim: true, fuse: true, line: 'Five plantains of pure regret.' },
  { id: 'santa', name: 'Santa Granada', icon: '✝️', ammo: 1, charge: true, aim: true, line: '¡ALELUYA! Huge.' },
  { id: 'cucaracha', name: 'La Cucaracha', icon: '🪳', ammo: 1, aim: false, line: 'Scuttles off. Tap ¡YA! to pop it.' },
  { id: 'escopeta', name: 'Escopeta', icon: '🔫', ammo: -1, aim: true, shots: 2, line: 'Two shots, straight line.' },
  { id: 'chancla', name: 'La Chancla', icon: '🩴', ammo: 2, aim: true, line: 'Mom\'s flip-flop. Swats along the aim.' },
  { id: 'mosquitos', name: 'Mosquito Strike', icon: '🦟', ammo: 1, target: true, wind: true, line: 'Tap a target. They do the rest.' },
  { id: 'dinamita', name: 'Dinamita', icon: '🧨', ammo: 1, aim: false, line: 'Drop it and run. 5 seconds.' },
  { id: 'mina', name: 'Mina Ácida', icon: '🟢', ammo: 2, aim: false, line: 'Arms in 2 s. Anyone close sets it off.' },
  { id: 'seda', name: 'Seda Ninja', icon: '🕸️', ammo: -1, aim: true, utility: true, line: 'Spider-silk rope. ¡YA! lets go.' },
  { id: 'agujero', name: 'Bug Hole', icon: '🌀', ammo: 2, target: true, line: 'Teleport. Tap where to.' },
  { id: 'pasar', name: 'Pasar', icon: '⏭️', ammo: -1, line: 'Skip your go.' },
];
export const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
export const startAmmo = () => Object.fromEntries(WEAPONS.map((w) => [w.id, w.ammo]));
/** Crate weapons, weighted. */
export const CRATE_POOL = [['pinata', 4], ['platano', 1], ['santa', 1], ['cucaracha', 2], ['chancla', 3], ['mosquitos', 2], ['dinamita', 3], ['mina', 3], ['agujero', 2]];
