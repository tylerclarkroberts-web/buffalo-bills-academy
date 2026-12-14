import * as T from 'three';
import { randomStream } from '../../../server/valley/land.js';

const { sin, cos, abs, min, max, floor, ceil } = Math;
const size = 512;
// Two large leaf shapes, a needle spray, timber, a leafy twig and grass.
// The inset border keeps adjacent masks apart through the first mip levels.
export const pine = [260, 4, 248, 248],
  fern = [4, 260, 248, 248],
  palm = [260, 260, 248, 248];
export const bark = [4, 4, 120, 120],
  twig = [132, 4, 120, 120],
  grass = [4, 132, 248, 120];

// A neutral cutout takes colour from the plant, its local environment and the
// sun. Paint this once in memory. No image requests, canvas or frame updates.
let pixels;
function paint() {
  const rng = randomStream(19027);
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < bytes.length; i += 4) bytes[i] = bytes[i + 1] = bytes[i + 2] = 176;
  function mark(x, y, shade) {
    const i = (y * size + x) * 4;
    bytes[i] = bytes[i + 1] = bytes[i + 2] = min(255, max(0, shade));
    bytes[i + 3] = 255;
  }
  // Tapered brush with a highlight on the raised vein.
  function stroke(tile, x, y, endX, endY, width, light, stem = false) {
    const dx = endX - x,
      dy = endY - y,
      len = Math.hypot(dx, dy);
    const ux = dx / len,
      uy = dy / len;
    const x0 = max(0, floor(min(x, endX) - width)),
      x1 = min(tile[2], ceil(max(x, endX) + width));
    const y0 = max(0, floor(min(y, endY) - width)),
      y1 = min(tile[3], ceil(max(y, endY) + width));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const u = ((i - x) * ux + (j - y) * uy) / len;
        if (u < 0 || u > 1) continue;
        const v = ((i - x) * uy - (j - y) * ux) / width;
        if (abs(v) > (stem ? 1 - u * 0.7 : (1 - u) * (0.55 + 2.5 * u))) continue;
        mark(tile[0] + i, tile[1] + j, light + 30 * u + (abs(v) < 0.085 ? 38 : v > 0 ? 5 : -23));
      }
  }

  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const u = i + 1.8 * sin(j * 0.11 + i * 0.18) + 2 * cos(j * 0.03 + i * 0.09);
      const cut = sin(u * 0.92) + 0.68 * sin(u * 1.7 + j * 0.04);
      mark(i, j, 174 + 34 * sin(u * 0.31) + cut * 27 - (cut < -0.68 ? 36 : 0) + 38 * rng());
    }
  for (const side of [-1, 1]) {
    // Overlapping secondary sprays give even the far conifer a ragged edge.
    for (let i = 0; i < 13; i++) {
      const t = i / 13,
        y = 17 + 207 * t,
        h = min(243 - y, 47 + rng() * 37);
      const span = side * (78 + 24 * sin(4 * t) + 13 * rng()) * (1 - t * t * 0.65);
      stroke(pine, 124, y, 124 + span, y + h, 9, 117, true);
      for (let k = 1; k <= 16; k++) {
        const x = 124 + (span * k) / 17,
          base = y + (h * k) / 17;
        const end = k % 2 ? 27 : -19;
        stroke(pine, x, base, x + side * (9 + rng() * 19), base + end, 4.75, 131 + k * 5 + rng() * 42);
      }
    }
    // Paired pinnae curl away from the central vein.
    for (const tile of [fern, palm]) {
      const n = tile === fern ? 14 : 21;
      for (let i = 0; i < n; i++) {
        const u = i / n,
          y = 21 + 209 * u + side * 2;
        const span = (33 + 79 * sin(0.51 + 2.57 * u)) * (1 - 0.64 * u * u) * (0.94 + rng() * 0.12);
        stroke(
          tile,
          124,
          y,
          124 + span * side,
          y + min(247 - y, span * (0.22 + 0.63 * u) + rng() * 7),
          tile === fern ? 6.3 : 3.9,
          127 + u * 54 + rng() * 47
        );
      }
      stroke(tile, 124, 0, 124, 248, 5, 195, true);
    }
    for (let i = 0; i < 5; i++) {
      const y = 8 + 19 * i;
      const dx = side * (46 - i * 5);
      stroke(twig, 60, y, 60 + dx, y + 23, 2.8, 89, true);
      for (let k = 1; k <= 6; k++) {
        const x = 60 + (dx * k) / 7;
        stroke(twig, x, y + k * 3, x + side * (8 + rng() * 16), y + k * 3 + (k % 2 ? -14 : 19), 9, 111 + rng() * 90);
      }
    }
  }
  stroke(twig, 60, 0, 60, 119, 3, 118, true);
  stroke(pine, 124, 0, 124, 248, 8, 162, true);
  for (let i = 0; i < 48; i++) {
    const x = 40 + rng() * 168;
    const s = (x - 124) / 104;
    const dx = 36 * s + 65 * (rng() - 0.48);
    const h = (52 + rng() * 67) * (1 - 0.36 * s * s);
    stroke(grass, x, 0, x + dx, h, 2.1 + rng() * 2.3, 111 + rng() * 97);
  }
  return bytes;
}

export function foliageAtlas() {
  pixels ??= paint();
  const texture = new T.DataTexture(pixels, size, size);
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Geometry in Facets is non-indexed. Assign a solid sample to the bare
// roots and stems between the bent, textured parts of a plant.
export function sheet(f) {
  const uv = [];
  function fill() {
    while (uv.length < (f.points.length / 3) * 2) uv.push(0.0625, 0.0625);
  }
  return {
    strip(tile, a, b, c, d, u0, u1, v0, v1, tint, shade) {
      fill();
      f.tri(a, b, c, tint, shade);
      f.tri(b, d, c, tint, shade);
      const x = (tile[0] + u0 * tile[2]) / size,
        y = (tile[1] + v0 * tile[3]) / size;
      const r = (tile[0] + u1 * tile[2]) / size,
        t = (tile[1] + v1 * tile[3]) / size;
      uv.push(x, y, r, y, x, t, r, y, r, t, x, t);
    },
    geometry() {
      fill();
      const g = f.geometry();
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      return g;
    },
  };
}
