// Canvas colours and shared mini game effects.
export const P5 = { red: '#e5161d', red2: '#a90d13', red3: '#ff4b55', ink: '#0b0b0d', ink2: '#1c1c21', paper: '#ffffff', paper2: '#efe9de', gold: '#ffd21f', gold2: '#c99a00', cyan: '#17d6e6', cyan2: '#0a8f9c', grey: '#8a8a92' };
export const TAU = Math.PI * 2;

/** Halftone that grows across a box: dots get bigger toward `to` (0 = top, 1 = bottom, or 'radial'). */
export function halftone(ctx, x, y, w, h, { color = P5.ink, gap = 7, max = 3.4, min = 0.2, dir = 'down', cx = 0.5, cy = 0.5, alpha = 1 } = {}) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = color; ctx.globalAlpha *= alpha;
  for (let j = 0, yy = y; yy < y + h + gap; yy += gap * 0.866, j++) {
    for (let xx = x + (j % 2 ? gap / 2 : 0); xx < x + w + gap; xx += gap) {
      let k;
      if (dir === 'down') k = (yy - y) / h; else if (dir === 'up') k = 1 - (yy - y) / h;
      else if (dir === 'right') k = (xx - x) / w; else if (dir === 'left') k = 1 - (xx - x) / w;
      else { const dx = (xx - (x + w * cx)) / w, dy = (yy - (y + h * cy)) / h; k = Math.min(1, Math.hypot(dx, dy) * 1.6); }
      const rr = min + (max - min) * Math.max(0, Math.min(1, k));
      if (rr > 0.15) { ctx.beginPath(); ctx.arc(xx, yy, rr, 0, TAU); ctx.fill(); }
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ shapes
/** A slanted panel (parallelogram). skew is the horizontal shift of the top edge, in px. */
export function slab(ctx, x, y, w, h, { skew = 10, fill = P5.ink, stroke = null, lw = 3, shadow = null } = {}) {
  const path = () => { ctx.beginPath(); ctx.moveTo(x + skew, y); ctx.lineTo(x + w + skew, y); ctx.lineTo(x + w - skew, y + h); ctx.lineTo(x - skew, y + h); ctx.closePath(); };
  if (shadow) { ctx.save(); ctx.translate(5, 5); path(); ctx.fillStyle = shadow; ctx.fill(); ctx.restore(); }
  path(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'miter'; ctx.stroke(); }
}
/** Radial speed rays from (x, y), alternating ink/red wedges. */
export function rays(ctx, x, y, R, { n = 22, a = P5.ink, b = null, spin = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    if (!b && i % 2) continue;
    const a0 = (i / n) * TAU + spin, a1 = ((i + 1) / n) * TAU + spin;
    ctx.fillStyle = i % 2 ? b : a; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R); ctx.lineTo(x + Math.cos(a1) * R, y + Math.sin(a1) * R); ctx.closePath(); ctx.fill();
  }
}
/** A hazard stripe band (danger, never plain red). */
export function hazard(ctx, x, y, w, h, { a = P5.gold, b = P5.ink, step = 14, off = 0 } = {}) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = a; ctx.fillRect(x, y, w, h); ctx.fillStyle = b;
  for (let s = x - h - step * 2 + (off % (step * 2)); s < x + w + h; s += step * 2) { ctx.beginPath(); ctx.moveTo(s, y + h); ctx.lineTo(s + h, y); ctx.lineTo(s + h + step, y); ctx.lineTo(s + step, y + h); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
/** Yellow title lettering, with a warm bevel over a navy outline. */
export function banner(ctx, text, x, y, size) {
  shout(ctx, text, x, y, size * 1.15, { fill: '#ffed64', shadow: '#ea772d', stroke: '#1f1640', rot: -.025 });
}
export function shout(ctx, text, x, y, size, { fill = P5.paper, shadow = '#9f4323', stroke = '#181839', align = 'center', rot = -.03, skew = -.06 } = {}) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `400 ${Math.round(size)}px Anton, Impact, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const o = Math.max(2, size * 0.07);
  ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeStyle = stroke; ctx.strokeText(text, o, o); ctx.fillStyle = shadow; ctx.fillText(text, o, o);
  ctx.strokeText(text, 0, 0); ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
  ctx.restore();
}
