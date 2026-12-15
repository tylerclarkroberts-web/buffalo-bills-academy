import { shade } from './genbust.js';

// The same 60 × 72 portrait as Bust's GenHead. The caller owns the canvas
// transform, and can omit the ears when they're already part of a 3D rig.
export function drawHead(ctx, { L, cx, cy, ears, skin, beard, hair }, includeEars = true) {
  for (const list of [includeEars ? ears : [], skin, beard, hair]) {
    for (const f of list) {
      ctx.fillStyle = f.fill;
      ctx.strokeStyle = f.fill;
      ctx.lineWidth = 0.3;
      const path = new Path2D(f.d);
      ctx.fill(path); ctx.stroke(path);
    }
  }
  if (L.brows) {
    ctx.strokeStyle = shade(L.hair, -0.3); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 11, cy - 5); ctx.lineTo(cx - 4, cy - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 11, cy - 5); ctx.lineTo(cx + 4, cy - 6); ctx.stroke();
  }
  ctx.fillStyle = '#1b1512';
  ctx.beginPath(); ctx.ellipse(cx - 7, cy, 2, 2.3, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 7, cy, 2, 2.3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade(L.skin, -0.18);
  ctx.fill(new Path2D(`M${cx} ${cy + 1} L${cx - 2.5} ${cy + 8} L${cx + 2} ${cy + 8} Z`));
  ctx.strokeStyle = shade(L.skin, -0.45); ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 5, cy + 13); ctx.quadraticCurveTo(cx, cy + 15.5, cx + 5, cy + 13); ctx.stroke();
}
