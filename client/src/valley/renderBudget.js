const { min, max, sqrt } = Math;

// Auto spends at most 1440p on the valley, or 720p on a small display.
// This only sets the backing buffer. Picking, labels and controls stay in CSS pixels.
export function renderBudget(width, height, dpr, quality, small) {
  const pixels = small ? 1280 * 720 : 2560 * 1440;
  const ceiling = min(dpr, small ? 1.14 : 1.32, sqrt(pixels / (width * height)), 4096 / max(width, height));
  const floor = min(0.61, ceiling * 0.76);
  const manual = {
    low: 0.72,
    high: min(dpr, 1.65),
    ultra: min(dpr, 2),
    cinematic: min(dpr, 2.5, sqrt((4096 * 2304) / (width * height)), 5120 / max(width, height)),
  };
  let frames = 0,
    elapsed = 0,
    fast = 0;
  return {
    scale: manual[quality] ?? (small && dpr > 1 ? min(ceiling, 0.96) : ceiling),
    low: quality === 'low' || (quality === 'auto' && small),
    get detail() {
      return quality === 'auto' ? (this.low ? 'low' : 'high') : quality;
    },
    get shadows() {
      return this.detail === 'high' || this.detail === 'ultra' || this.detail === 'cinematic';
    },
    sample(dt) {
      frames++;
      elapsed += dt;
      if (elapsed < 0.8) return 0;
      const fps = frames / elapsed;
      frames = elapsed = 0;
      if (quality !== 'auto') return fps;
      // Relieve sustained load quickly. Require four healthy intervals for
      // each step back up so a quick turn toward the sky won't resize twice.
      fast = fps > 54 ? fast + 1 : 0;
      if (fps < 28) this.scale = max(floor, this.scale * (fps < 22 ? 0.76 : 0.88));
      if (fast === 4) {
        this.scale = min(ceiling, this.scale * 1.12);
        fast = 0;
      }
      // A capped 4K screen can be fast. Judge detail against the available
      // resolution, with separate thresholds for entering and leaving Low.
      this.low = small || this.scale < min(1, ceiling) * (this.low ? 0.94 : 0.85);
      return fps;
    },
  };
}
