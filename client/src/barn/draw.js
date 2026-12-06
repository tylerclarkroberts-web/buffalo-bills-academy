// The Barn: the egg in its straw nest, speckled and wobbling, cracking as hatch time nears.
// Gross on purpose, cartoon only (no blood, no gore).
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The egg: speckled, wobbling, cracking more as hatch time nears (`p` 0..1). */
export function drawEgg(ctx, { w, h, t = 0, p = 0, still = false, poke = 0 }) {
  const u = Math.min(w, h) / 220, T = still ? 0 : t / 1000;
  const cx = w / 2, base = h * 0.86;
  const wob = (still ? 0 : Math.sin(T * (1.5 + p * 4)) * (0.03 + p * 0.08)) + (poke ? Math.sin(poke * 25) * poke * 0.25 : 0);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(cx, base + 2 * u, 50 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();
  // straw nest
  ctx.strokeStyle = '#c8a04a'; ctx.lineWidth = 2 * u; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI; ctx.beginPath(); ctx.moveTo(cx - 60 * u + i * 4.6 * u, base); ctx.lineTo(cx - 54 * u + i * 4.6 * u + Math.cos(a * 7) * 8 * u, base - 14 * u - Math.sin(a) * 6 * u); ctx.stroke(); }
  ctx.translate(cx, base - 6 * u); ctx.rotate(wob);
  const g = ctx.createRadialGradient(-14 * u, -84 * u, 6 * u, 0, -56 * u, 70 * u); g.addColorStop(0, '#f4f0d8'); g.addColorStop(1, '#a8a07a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -56 * u, 42 * u, 56 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5 * u; ctx.stroke();
  const R = rng(0xe66); ctx.fillStyle = 'rgba(90,110,50,0.55)';
  for (let i = 0; i < 18; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()); ctx.beginPath(); ctx.arc(Math.cos(a) * r * 34 * u, -56 * u + Math.sin(a) * r * 46 * u, (2 + R() * 5) * u, 0, Math.PI * 2); ctx.fill(); }
  // a vein or two pulsing under the shell (gross, not gory)
  ctx.strokeStyle = `rgba(150,60,90,${0.25 + (still ? 0 : Math.sin(T * 2.4) * 0.1)})`; ctx.lineWidth = 1.6 * u;
  ctx.beginPath(); ctx.moveTo(-20 * u, -30 * u); ctx.bezierCurveTo(-8 * u, -50 * u, 10 * u, -40 * u, 14 * u, -70 * u); ctx.stroke();
  const cracks = Math.floor(p * 5);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.8 * u;
  for (let c = 0; c < cracks; c++) { const sx = (-24 + c * 12) * u, sy = (-70 + (c % 2) * 18) * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 6 * u, sy + 6 * u); ctx.lineTo(sx + 2 * u, sy + 12 * u); ctx.lineTo(sx + 9 * u, sy + 18 * u); ctx.stroke(); }
  if (p > 0.6) { ctx.fillStyle = '#ffef8a'; const blinkOn = still || (T % 3) > 0.15; if (blinkOn) { ctx.beginPath(); ctx.arc(-4 * u, -62 * u, 3 * u, 0, Math.PI * 2); ctx.fill(); } } // something in there is looking out
  ctx.restore();
}
