import * as T from 'three';
import { hashSeed, headPartsFromHash } from '../avatar/genbust.js';
import { drawHead } from '../avatar/drawHead.js';

// Make one portrait per field actor. A late model, the arrival and the
// time-slip double can all borrow it while the same PNG is in flight.
export function minerPortrait({ id, colors, face }) {
  const parts = headPartsFromHash(face?.gen ?? hashSeed(id), colors?.skin);
  const photo = face?.photo != null;
  const portrait = {
    hair: photo ? '#382123' : parts.L.hair,
    style: photo ? 'short' : parts.L.style,
    map: null,
  };
  if (typeof document === 'undefined') return portrait;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  portrait.map = map;
  map.colorSpace = T.SRGBColorSpace;

  function paint(image) {
    // Both eye lines land at (128,128). The helmet hides the crown.
    if (image) {
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(image, 13, 12, 230, 248);
      // Old avatar uploads can be valid PNGs with no visible face.
      const pixels = ctx.getImageData(96, 96, 64, 64).data;
      if (!pixels.some((value, i) => i % 4 === 3 && value > 0)) return paint();
      ctx.globalCompositeOperation = 'destination-over';
    }
    ctx.fillStyle = parts.L.skin;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'source-over';
    if (!image) {
      ctx.save();
      ctx.translate(128, 128);
      ctx.scale(5.25, 4.65);
      ctx.translate(-parts.cx, -parts.cy);
      drawHead(ctx, parts, false);
      ctx.restore();
    }
    // Fade into the ears and underside of the jaw. Keep the rest of the
    // texture opaque so an edited-out area can't punch through the skull.
    const edge = ctx.createRadialGradient(128, 128, 83, 128, 128, 121);
    edge.addColorStop(0, parts.L.skin + '00');
    edge.addColorStop(1, parts.L.skin);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 256, 256);
    // All non-head vertices sample this neutral corner, retaining their
    // vertex dyes in the same draw as the textured face.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 252, 4, 4);
    map.needsUpdate = true;
  }
  paint();
  if (photo) {
    const image = new Image();
    const release = () => {
      image.onload = image.onerror = null;
      map.removeEventListener('dispose', release);
    };
    map.addEventListener('dispose', release);
    image.onload = () => {
      release();
      paint(image);
    };
    image.onerror = release; // Keep the generated stand-in.
    image.src = `/api/avatars/${encodeURIComponent(id)}.png?v=${face.photo}`;
  }
  return portrait;
}

// The face is the last shell on both rigs. Unwrap in bind space around
// the +Z axis. Run the seam along the unpainted margin behind the ears.
export function wrapPortrait(mesh, portrait, count) {
  const { position } = mesh.geometry.attributes;
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
  for (let i = position.count - count; i < position.count; i++) {
    const angle = Math.atan2(position.getX(i), position.getZ(i) - 0.02);
    const u = T.MathUtils.clamp(0.5 + angle / 3.1, 0.02, 0.98);
    const v = Math.abs(angle) > 2 ? 0.97 : T.MathUtils.clamp(0.5 + (position.getY(i) - 1.58) / 0.4, 0.03, 0.97);
    uv.setXY(i, u, v);
  }
  mesh.geometry.setAttribute('uv', uv);
  mesh.material.map = portrait.map;
}
