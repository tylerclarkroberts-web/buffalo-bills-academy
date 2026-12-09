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

/** A Shaft 13 amber lump or red-veined shale fossil in straw under a heat lamp (`kind`: 'amber' | 'stone'). */
export function drawFossil(ctx, { kind = 'stone', w, h, t = 0, p = 0, still = false, poke = 0 }) {
  const u = Math.min(w, h) / 220, T = still ? 0 : t / 1000;
  const cx = w / 2, base = h * 0.86;
  const wob = (still ? 0 : Math.sin(T * (1.2 + p * 3)) * (0.015 + p * 0.05)) + (poke ? Math.sin(poke * 25) * poke * 0.2 : 0);
  ctx.save();
  // overhead clamp-on heat lamp glow pool + volumetric cone
  const lamp = ctx.createRadialGradient(cx, base - 58 * u, 8 * u, cx, base - 52 * u, 96 * u);
  lamp.addColorStop(0, kind === 'amber' ? 'rgba(255,180,60,0.32)' : 'rgba(235,105,65,0.28)');
  lamp.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lamp; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = kind === 'amber' ? 'rgba(255,190,72,0.11)' : 'rgba(240,118,72,0.09)';
  ctx.beginPath();
  ctx.moveTo(cx - 18 * u, 20 * u);
  ctx.lineTo(cx + 18 * u, 20 * u);
  ctx.lineTo(cx + 76 * u, base);
  ctx.lineTo(cx - 76 * u, base);
  ctx.closePath();
  ctx.fill();
  // clamp-on barn heat-lamp fixture at top center
  ctx.fillStyle = '#b8893a'; ctx.fillRect(cx - 5 * u, 0, 10 * u, 8 * u);
  ctx.fillStyle = '#2a2628'; ctx.beginPath(); ctx.moveTo(cx - 11 * u, 6 * u); ctx.lineTo(cx + 11 * u, 6 * u);
  ctx.lineTo(cx + 22 * u, 21 * u); ctx.lineTo(cx - 22 * u, 21 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#141113'; ctx.lineWidth = 1.4 * u; ctx.stroke();
  ctx.fillStyle = '#fff2b2'; ctx.beginPath(); ctx.ellipse(cx, 21 * u, 9 * u, 3.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  // tiny rising dust / resin motes inside the heat cone
  const mCol = kind === 'amber' ? 'rgba(255,232,140,0.72)' : 'rgba(255,168,120,0.68)';
  ctx.fillStyle = mCol;
  for (let i = 0; i < 5; i++) {
    const phase = still ? i * 0.19 : (T * 0.35 + i * 0.21) % 1;
    const mx = cx + (-38 + i * 19 + (still ? 0 : Math.sin(T * 1.4 + i) * 5)) * u;
    const my = base - (24 + phase * 110) * u;
    const mr = (1.3 + (i % 2) * 0.7) * u;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.ellipse(cx, base + 2 * u, 54 * u, 10 * u, 0, 0, Math.PI * 2); ctx.fill();
  // straw nest
  ctx.strokeStyle = '#c8a04a'; ctx.lineWidth = 2 * u;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx - 58 * u + i * 4.8 * u, base);
    ctx.lineTo(cx - 52 * u + i * 4.8 * u + Math.cos(a * 6) * 7 * u, base - 13 * u - Math.sin(a) * 5 * u);
    ctx.stroke();
  }
  ctx.translate(cx, base - 6 * u); ctx.rotate(wob);
  if (kind === 'amber') {
    const poly = [[-36, -18], [-44, -52], [-22, -96], [10, -106], [42, -74], [38, -28], [16, -6], [-18, -4]];
    const g = ctx.createRadialGradient(-10 * u, -72 * u, 8 * u, 0, -54 * u, 68 * u);
    g.addColorStop(0, '#ffe88a'); g.addColorStop(0.55, '#e88b1a'); g.addColorStop(1, '#7a3408');
    ctx.fillStyle = g;
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a1804'; ctx.lineWidth = 2 * u; ctx.stroke();
    // curled inclusion silhouette + tiny trapped air bubbles
    ctx.fillStyle = 'rgba(42,18,6,0.52)';
    ctx.beginPath(); ctx.ellipse(0, -54 * u, 16 * u, 22 * u, -0.35, 0, Math.PI * 2); ctx.fill();
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(-10 * u, (-54 + i * 7) * u); ctx.lineTo(-22 * u, (-48 + i * 8) * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10 * u, (-54 + i * 7) * u); ctx.lineTo(22 * u, (-48 + i * 8) * u); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,244,190,0.65)';
    for (const [bx, by, br] of [[-18, -74, 3.2], [18, -68, 2.4], [14, -36, 2.8], [-16, -32, 2]]) {
      ctx.beginPath(); ctx.arc(bx * u, by * u, br * u, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const poly = [[-42, -10], [-48, -44], [-30, -96], [8, -108], [44, -84], [46, -36], [28, -4], [-14, -2]];
    const g = ctx.createLinearGradient(-34 * u, -100 * u, 36 * u, -10 * u);
    g.addColorStop(0, '#745c56'); g.addColorStop(0.55, '#4b3838'); g.addColorStop(1, '#2a1d1f');
    ctx.fillStyle = g;
    ctx.beginPath();
    poly.forEach(([x, y], i) => (i ? ctx.lineTo(x * u, y * u) : ctx.moveTo(x * u, y * u)));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#190f11'; ctx.lineWidth = 2 * u; ctx.stroke();
    // red mineral veins & segmented trilobite/arthropod relief ribs
    ctx.strokeStyle = 'rgba(185,62,48,0.45)'; ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.moveTo(-34 * u, -64 * u); ctx.lineTo(28 * u, -34 * u); ctx.stroke();
    ctx.fillStyle = 'rgba(220,200,165,0.34)';
    ctx.beginPath(); ctx.ellipse(0, -56 * u, 16 * u, 28 * u, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(235,216,182,0.5)'; ctx.lineWidth = 1.6 * u;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.arc(0, (-56 + i * 7) * u, 14 * u, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
  }
  const cracks = Math.floor(p * 5);
  for (let c = 0; c < cracks; c++) {
    const sx = (-22 + c * 11) * u, sy = (-74 + (c % 2) * 20) * u;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 6 * u, sy + 7 * u); ctx.lineTo(sx + 1 * u, sy + 14 * u); ctx.lineTo(sx + 8 * u, sy + 20 * u);
    ctx.strokeStyle = kind === 'amber' ? 'rgba(255,190,60,0.4)' : 'rgba(255,90,48,0.4)'; ctx.lineWidth = 4.2 * u; ctx.stroke();
    ctx.strokeStyle = kind === 'amber' ? '#fff3a8' : '#ff7b52'; ctx.lineWidth = 1.8 * u; ctx.stroke();
  }
  if (p > 0.58) {
    ctx.fillStyle = '#ffef8a';
    const blinkOn = still || (T % 3) > 0.15;
    if (blinkOn) {
      ctx.beginPath(); ctx.arc(-6 * u, -60 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3 * u, -60 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
