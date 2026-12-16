// Capsules along the animal's forward axis, with tapered head and tail.
const sizes = {
  tyrannosaurus: [1.1, 3.8, 5],
  spinosaurus: [1, 4.8, 6],
  velociraptor: [0.35, 1.45, 1.7],
  triceratops: [1.18, 3.5, 3.7],
  parasaurolophus: [0.9, 3, 4],
  brontosaurus: [2.35, 5, 12],
  brachiosaurus: [1.7, 3.8, 8],
  stegosaurus: [1.18, 3, 4.5],
  ankylosaurus: [1, 2.9, 4],
  pachycephalosaurus: [0.44, 2.6, 2.4],
  allosaurus: [0.92, 3.1, 4],
  dilophosaurus: [0.48, 2.7, 2.6],
};
export function bodyGap(a, x, z) {
  const [radius, front, back] = sizes[a.species];
  const dx = x - a.x,
    dz = z - a.z;
  const along = dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw);
  const side = dx * Math.cos(a.yaw) + dz * Math.sin(a.yaw);
  const reach = along > 0 ? front : back;
  const end = Math.max(0, Math.abs(along) - reach);
  const taper = Math.max(0, Math.min(1, (Math.abs(along) / reach - 0.44) / 0.56));
  return Math.hypot(side, end) - radius * (1 - taper * (along > 0 ? 0.44 : 0.69)) - 0.38;
}
export function hitsBody(bodies, x, z) {
  return bodies?.some((a) => Math.abs(x - a.x) < 15 && Math.abs(z - a.z) < 15 && bodyGap(a, x, z) < 0);
}
export const contacts = new WeakMap();
