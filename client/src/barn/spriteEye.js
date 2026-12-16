// Slightly taller glass beads, lit from the same corner on both sides.
// Work in the species' 64-grid coordinates, including on a scaled miner head.
export function spriteEye(c, x, y, r = 1.8, lens = null) {
  // Leave a dark bridge between close-set eyes. Even a stalked eye
  // grows by less than one original pixel across its full diameter.
  const gap = Math.abs(31.5 - x);
  const rx = r + Math.max(0, Math.min(.28, gap ? gap - r - .32 : .28));
  const ry = r + .38;
  c.ell(x, y, rx, ry, lens ? 'Z' : 'E', false);
  if (lens) {
    c.ell(x, y, rx * .64, ry * .64, lens, false);
  } else {
    // A cool reflection under the pupil separates it from dark shells.
    c.ell(x + rx * .14, y + ry * .55, rx * .46, ry * .215, 'iris', false);
  }
  const gx = x - rx * .29, gy = y - ry * .34;
  if (c.f === 1) c.put(gx, gy, 'G');
  else {
    const light = Math.max(.54, rx * (lens ? .25 : .33));
    c.ell(gx, gy, light, light, 'G', false);
  }
}
