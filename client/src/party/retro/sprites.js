// Menus and two-dimensional minigames share the board's exact six meshes.
// Bake the handful of poses to tiny sprites once. No extra WebGL contexts,
// canvas readbacks or image loads during a timed round.
import { Color, Vector3 } from 'three';
import { traitsOf } from './traits.js';
import { createCowpoke } from './cowpoke.js';

// Orthographic projection, looking down -Z. One flat colour per triangle.
function triangle(a, b, c, color, pixels, depth) {
  const { width, height, data } = pixels;
  const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
  const area = bx * cy - by * cx;
  if (area >= 0) return; // back face (canvas Y points down)
  const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x)));
  const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
  const right = Math.min(width - 1, Math.max(a.x, b.x, c.x));
  const bottom = Math.min(height - 1, Math.max(a.y, b.y, c.y));
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const u = ((x - a.x) * cy - (y - a.y) * cx) / area;
    const v = ((y - a.y) * bx - (x - a.x) * by) / area;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const i = y * width + x, z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
    if (z < depth[i]) continue;
    depth[i] = z;
    data[i * 4] = color.r * 255;
    data[i * 4 + 1] = color.g * 255;
    data[i * 4 + 2] = color.b * 255;
    data[i * 4 + 3] = 255;
  }
}

const sun = new Vector3(-0.55, 0.85, 0.8).normalize();
function bake(person, mode) {
  const model = createCowpoke(person);
  const step = mode === 'left' ? -1 : mode === 'right' ? 1 : 0;
  const headOnly = mode === 'head' || mode === 'rear';
  const close = headOnly || mode === 'bust';
  const angle = mode === 'rear' ? Math.PI : mode === 'head' ? 0 : mode === 'bust' ? 0.2 : 0.42;
  model.rotation.set(0.08, angle, 0);
  model.userData.pose(step * Math.PI / 24, step ? 'walk' : mode, 0.06);
  model.updateMatrixWorld();
  const canvas = document.createElement('canvas');
  const w = canvas.width = close ? 96 : 144;
  const h = canvas.height = headOnly ? 86 : close ? 110 : 160;
  const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(w, h);
  const depth = new Float32Array(w * h).fill(-Infinity);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), lit = new Color();
  model.traverse((mesh) => {
    if (!mesh.isMesh || (headOnly && mesh.name !== 'head')) return;
    const { position, normal, color } = mesh.geometry.attributes;
    const project = (p, i) => {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      p.x = w / 2 + p.x * (close ? 134 : 146);
      p.y = (1.025 - p.y) * (close ? 134 : 146);
    };
    for (let i = 0; i < position.count; i += 3) {
      project(a, i); project(b, i + 1); project(c, i + 2);
      n.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld);
      if (n.z <= 0) continue;
      const brightness = 0.45 + 0.8 * Math.max(0, n.dot(sun));
      lit.fromBufferAttribute(color, i).multiplyScalar(brightness).convertLinearToSRGB();
      triangle(a, b, c, lit, pixels, depth);
    }
  });
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

const cache = new Map();
export function portrait(person, mode = 'idle') {
  const key = `${traitsOf(person).key}|${person?.color}|${mode}`;
  if (cache.has(key)) return cache.get(key);
  const sprite = bake(person, mode);
  cache.set(key, sprite);
  if (cache.size > 96) cache.delete(cache.keys().next().value);
  return sprite;
}

// Keep the head canvas convention used by the existing minigame simulations.
// A caller can also ask for the matching whole figure in its team's colour.
export function headSprite(person) {
  const head = portrait(person, 'head');
  const { id, avatar, hat, hatColor, cast, color } = person;
  head.rider = { id, avatar: { seed: avatar?.seed, skinTone: avatar?.skinTone }, hat, hatColor, cast, color };
  return head;
}

export function drawRider(ctx, head, color, height, phase, mode) {
  const stride = Math.sin(phase);
  const pose = mode || (stride < -0.4 ? 'left' : stride > 0.4 ? 'right' : 'idle');
  const sprite = portrait({ ...head?.rider, color }, pose);
  const k = height / 146;
  ctx.drawImage(sprite, -72 * k, -150 * k, 144 * k, 160 * k);
}
