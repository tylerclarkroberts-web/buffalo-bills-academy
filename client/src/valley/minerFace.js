import * as T from 'three';
import { hashSeed, headPartsFromHash, shade } from '../avatar/genbust.js';
import { drawHead } from '../avatar/drawHead.js';
import { ranges } from '../../../server/valley/locker.js';

// Count solid pixels in each row and column. Ignore sparse rows and
// columns at the margins so a stray brush speck can't shrink the head.
export function measureMinerPhoto({ data, width, height }) {
  const cols = new Uint32Array(width), rows = new Uint32Array(height);
  let total = 0;
  for (let i = 0; i < width * height; i++) {
    if (data[i * 4 + 3] < 128) continue;
    cols[i % width]++;
    rows[Math.floor(i / width)]++;
    total++;
  }
  if (!total) return null;
  function bounds(counts) {
    const threshold = Math.max(...counts) * 0.1;
    let start = 0, end = counts.length;
    while (counts[start] < threshold) start++;
    while (counts[end - 1] < threshold) end--;
    return { size: end - start, center: (start + end) / 2 };
  }
  return { width, height, across: bounds(cols), down: bounds(rows) };
}

export function fitMinerPhoto({ width, height, across, down }, shape = {}) {
  const limit = (key, n) => Math.round(T.MathUtils.clamp(n, ranges[key][0], ranges[key][1]));
  const aspect = across.size / down.size;
  const headWidth = shape.headWidth ?? limit('headWidth', Math.min(100, 125 * aspect));
  const headHeight = shape.headHeight ?? limit('headHeight', Math.max(100, 140 - 40 * aspect));
  // In the 256px unwrap, span both cheeks but leave room under the brim
  // for the eyes and above the scarf for the mouth. Match paint() below.
  const zoom = limit('zoom', 202 * headHeight * height / (284 * down.size));
  const scale = 284 * zoom / (100 * height);
  const stretch = limit('width', 260 * headWidth / (scale * across.size));
  return {
    headWidth, headHeight, jaw: shape.jaw ?? 86, zoom, width: stretch,
    x: limit('x', (width / 2 - across.center) * scale * stretch / 256),
    y: limit('y', (height * 0.49 - down.center) * scale / 2.56 - 4),
  };
}

// Make one portrait per field actor. A late model, the arrival and the
// time-slip double can all borrow it while the same PNG is in flight.
export function minerPortrait({ id, colors, face, outfit = {} }, onPhoto) {
  const parts = headPartsFromHash(face?.gen ?? hashSeed(id), colors?.skin);
  const photo = face?.photo != null;
  const portrait = {
    hair: outfit.hair ?? parts.L.hair,
    style: outfit.style ?? parts.L.style,
    outfit, photo,
    map: null,
  };
  if (typeof document === 'undefined') return portrait;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  portrait.map = map;
  map.colorSpace = T.SRGBColorSpace;

  let fit = face?.fit, source, shape = outfit;
  function paint(image) {
    if (image) {
      ctx.clearRect(0, 0, 256, 256);
      const { x = 0, y = 0, zoom = 100, width = 100, tilt = 0, light = 100 } = fit ?? {};
      const scale = 284 * zoom / (100 * image.naturalHeight);
      ctx.save();
      ctx.translate(128, 128);
      // Move the skull around the photo without stretching the features.
      ctx.scale(100 / (shape.headWidth ?? 100), 100 / (shape.headHeight ?? 100));
      ctx.translate(x * 2.56, y * 2.56);
      ctx.rotate(tilt * Math.PI / 180);
      ctx.scale(scale * width / 100, scale);
      ctx.filter = 'brightness(' + light + '%)';
      ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight * 0.49);
      // Feather the cutout itself as well as the edge of the skull, so
      // moving or zooming out doesn't leave a sharp line on either cheek.
      ctx.filter = 'none';
      ctx.scale(image.naturalWidth, image.naturalHeight);
      const fade = ctx.createRadialGradient(0, 0, 0.32, 0, 0, 0.51);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(1, '#fff0');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = fade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      // Old avatar uploads can be valid PNGs with no visible face.
      const pixels = ctx.getImageData(96, 96, 64, 64).data;
      if (!pixels.some((value, i) => i % 4 === 3 && value > 0)) {
        paint();
        return false;
      }
      ctx.globalCompositeOperation = 'destination-over';
    }
    ctx.fillStyle = parts.L.skin;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'source-over';
    if (!image) {
      ctx.save();
      ctx.translate(128, 128);
      ctx.scale(5.6, 4.65);
      ctx.translate(-parts.cx, -parts.cy);
      // The 3D rig supplies the hair and ears. Omit the flat crown that
      // otherwise cuts across the forehead just below the hard hat.
      drawHead(ctx, { ...parts, L: { ...parts.L, hair: portrait.hair }, hair: [], beard: [] }, false);
      drawBeard(ctx, outfit.beard ?? (parts.L.beard ? 'full' : 'none'), outfit.whiskers ?? parts.L.hair);
      ctx.restore();
    }
    // Fade into the ears and underside of the jaw. Keep the rest of the
    // texture opaque so an edited-out area can't punch through the skull.
    const edge = ctx.createRadialGradient(128, 128, image ? 64 : 88, 128, 128, 122);
    edge.addColorStop(0, parts.L.skin + '00');
    edge.addColorStop(1, parts.L.skin);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 256, 256);
    // All non-head vertices sample this neutral corner, retaining their
    // vertex dyes in the same draw as the textured face.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 252, 4, 4);
    map.needsUpdate = true;
    return true;
  }
  paint();
  if (photo) {
    // Refitting an already decoded PNG only changes the texture.
    if (onPhoto) portrait.refit = (next, proportions) => {
      fit = next;
      shape = proportions;
      if (source) onPhoto(paint(source));
    };
    const image = new Image();
    const release = () => {
      image.onload = image.onerror = null;
      map.removeEventListener('dispose', release);
    };
    map.addEventListener('dispose', release);
    image.onload = () => {
      release();
      let bounds;
      if (onPhoto) {
        source = image;
        const measure = document.createElement('canvas');
        measure.width = image.naturalWidth;
        measure.height = image.naturalHeight;
        const pixels = measure.getContext('2d');
        pixels.drawImage(image, 0, 0);
        bounds = measureMinerPhoto(pixels.getImageData(0, 0, measure.width, measure.height));
      }
      const visible = paint(image);
      onPhoto?.(visible, bounds);
    };
    image.onerror = () => { release(); onPhoto?.(false); };
    image.src = `/api/avatars/${encodeURIComponent(id)}.png?v=${face.photo}`;
  }
  return portrait;
}

function drawBeard(ctx, beard, color) {
  if (beard === 'none') return;
  ctx.fillStyle = color;
  if (beard === 'full') {
    ctx.fill(new Path2D('M10 36L16 40 20 48 25 52H35L40 48 44 40 50 36 48 51 38 59 30 61 22 59 12 51Z'));
  } else if (beard === 'goatee') {
    ctx.fill(new Path2D('M22 49L27 52H33L38 49 36 57 30 60 24 57Z'));
  }
  ctx.fill(new Path2D('M30 46L25 45 21 47 18 51 24 49 30 47 36 49 42 51 39 47 35 45Z'));
  ctx.fillStyle = shade(color, -0.22);
  ctx.fill(new Path2D('M30 46L18 51 25 49 30 47 35 49 42 51Z'));
}

// The face is the last shell on both rigs. Unwrap in bind space around
// the +Z axis. Run the seam along the unpainted margin behind the ears.
export function wrapPortrait(mesh, portrait, count) {
  const { position } = mesh.geometry.attributes;
  mesh.geometry.userData.faceStart = position.count - count;
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = position.count - count; i < position.count; i++) {
    const angle = Math.atan2(position.getX(i), position.getZ(i) - 0.02);
    // 2.12 radians on the 22 cm skull matches the vertical span. The old
    // 3.1-radian wrap flattened a square selfie across both cheeks.
    const u = T.MathUtils.clamp(0.5 + angle / (portrait.photo ? 2.12 : 2.55), 0.02, 0.98);
    const v = Math.abs(angle) > 2 ? 0.97 : T.MathUtils.clamp(0.5 + (position.getY(i) - 1.58) / (portrait.photo ? 0.47 : 0.4), 0.03, 0.97);
    uv.setXY(i, u, v);
  }
  mesh.geometry.setAttribute('uv', uv);
  mesh.material.map = portrait.map;
  // A little bounced light under the brim. Other parts sample (0, 0).
  const rigShader = mesh.material.onBeforeCompile;
  mesh.material.onBeforeCompile = (shader) => {
    rigShader(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      #ifdef USE_MAP
        if (vMapUv.x > .01) outgoingLight = max(outgoingLight, diffuseColor.rgb * .42);
      #endif
      #include <opaque_fragment>
    `);
  };
}

// Taper only the face shell below the ears. Work from the original mesh so
// dragging back to 100% undoes the edit exactly, including the smooth normals.
export function shapeJaw(geometry, jaw = 100) {
  const state = geometry.userData;
  if ((state.jaw ?? 100) === jaw) return;
  const { position, normal } = geometry.attributes;
  const first = state.faceStart;
  state.jaw = jaw;
  state.restFace ??= position.array.slice(first * 3);
  state.restNormals ??= normal.array.slice(first * 3);
  const n = new T.Vector3();
  for (let i = first; i < position.count; i++) {
    const j = (i - first) * 3;
    const x = state.restFace[j], y = state.restFace[j + 1];
    if (y >= 1.54) continue;
    const t = Math.min(1, (1.54 - y) / 0.13);
    const scale = 1 + (jaw / 100 - 1) * t * t * (3 - 2 * t);
    const slope = (1 - jaw / 100) * 6 * t * (1 - t) / 0.13;
    position.setX(i, x * scale);
    n.fromArray(state.restNormals, j);
    if (jaw !== 100) {
      n.x /= scale;
      n.y -= n.x * x * slope;
      n.normalize();
    }
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  position.needsUpdate = normal.needsUpdate = true;
}
