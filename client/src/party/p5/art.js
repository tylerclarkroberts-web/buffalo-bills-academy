// Painted bug sprites and the illustrated fallback for browsers without WebGL.
const BASE = '/party-art';
export const ART = {
  board: `${BASE}/board-map.webp`, boardLo: `${BASE}/board-map-lo.webp`,
  bug: (plan) => `${BASE}/bugs/${plan}.webp`,
};
// ---------------------------------------------------------------- image cache (canvas use)
const cache = new Map();
/** An <img> for `url`, loading once; `.ok` is true when it can be drawn. */
export function img(url) {
  let im = cache.get(url);
  if (!im) {
    im = new Image(); im.decoding = 'async'; im.ok = false;
    im.ready = new Promise((res) => { im.onload = () => { im.ok = true; res(im); }; im.onerror = () => res(im); });
    im.src = url; cache.set(url, im);
  }
  return im;
}
// ---------------------------------------------------------------- painted bugs (tinted, with a sticker outline)
const bugCache = new Map();
/** A painted bug sprite tinted to `col`, `size` px square with a white sticker rim, or null until the art loads. */
export function paintedBug(plan, col, size) {
  const im = img(ART.bug(plan));
  if (!im.ok) return null;
  const sb = Math.max(12, Math.round(size / 8) * 8), key = `${plan}|${col}|${sb}`;
  let c = bugCache.get(key);
  if (c) return c;
  const d = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1), S = Math.round(sb * d), pad = Math.round(S * 0.08);
  // tint: multiply the pale painting by the species colour, keep the alpha
  const t = document.createElement('canvas'); t.width = t.height = S; const tx = t.getContext('2d');
  tx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad);
  tx.globalCompositeOperation = 'multiply'; tx.fillStyle = col; tx.fillRect(0, 0, S, S);
  tx.globalCompositeOperation = 'destination-in'; tx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad);
  // rim: the silhouette in paper, nudged round 8 ways, under the tinted bug
  c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const sil = document.createElement('canvas'); sil.width = sil.height = S; const sx = sil.getContext('2d');
  sx.drawImage(im, pad, pad, S - 2 * pad, S - 2 * pad); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, S, S);
  const r = Math.max(1.5, S * 0.022);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; x.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r); }
  x.drawImage(t, 0, 0);
  c.size = sb; bugCache.set(key, c);
  if (bugCache.size > 200) bugCache.delete(bugCache.keys().next().value);
  return c;
}
