// Quick Draw: five duels on Main Street. Calhoun holds the hankie; when the sign says DRAW, tap. Tap on a decoy
// (DRAWERS, DRAMA…) or too early and you shoot your own boot. Each duel is worth up to 600 (600 minus your ms).
import { PAL, TAU, rng, desert, cowpoke, roundRect, ease, sfx, buzz, img, ready, cactus } from '../kit.js';

const ROUNDS = 5, WINDOW = 1.0;
const DECOYS = ['DRAWERS', 'DRAMA', 'DRAWL', 'DRY', 'BRAWL', 'DRAPE'];
const FOES = [
  { name: 'Cardboard Clem', body: '#7a5236', hat: '#2a1a10' },
  { name: 'The Foreman (cutout)', body: '#4a5a3a', hat: '#c9b07a' },
  { name: 'Tumbleweed Pete', body: '#b08a50', hat: '#5a3a22' },
  { name: 'Mustache Mazode', body: '#3a3026', hat: '#111' },
  { name: 'Big Iron Irene', body: '#8a2f3a', hat: '#e8d8b8' },
];

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const plan = Array.from({ length: ROUNDS }, (_, i) => ({ wait: 1.3 + r() * 2.2, decoy: i >= 2 && r() < 0.6 ? { at: 0.5 + r() * 0.6, word: DECOYS[Math.floor(r() * DECOYS.length)] } : null, foe: FOES[i] }));
  const cal = img('/calhoun/point.png');
  const g = {
    score: 0, over: false, time: null, progress: `Duel 1 of ${ROUNDS}`, label: 'points',
    round: 0, t: 0, phase: 'ready', ms: null, results: [], sign: null, fall: 0, recoil: 0, boot: 0,
  };
  const ground = h * 0.72;
  const next = () => { g.round += 1; if (g.round >= ROUNDS) { g.over = true; g.phase = 'done'; return; } g.phase = 'ready'; g.t = 0; g.ms = null; g.fall = 0; g.recoil = 0; g.boot = 0; g.progress = `Duel ${g.round + 1} of ${ROUNDS}`; };
  g.update = (dt) => {
    if (g.over) return;
    g.t += dt; const p = plan[g.round];
    if (g.phase === 'ready' && g.t > 0.9) { g.phase = 'wait'; g.t = 0; sfx.tick(); }
    else if (g.phase === 'wait') {
      if (p.decoy && g.t >= p.decoy.at && g.t < p.decoy.at + 0.55) { if (g.sign !== p.decoy.word) { g.sign = p.decoy.word; sfx.tick(); } }
      else g.sign = null;
      if (g.t >= p.wait) { g.phase = 'draw'; g.t = 0; g.sign = 'DRAW!'; sfx.bang(); J.flash(PAL.cream, 0.1); }
    } else if (g.phase === 'draw' && g.t > WINDOW) { g.phase = 'slow'; g.t = 0; g.results.push(0); sfx.bad(); J.pop(w / 2, h * 0.36, 'TOO SLOW', { c: PAL.clay }); g.recoil = 1; }
    else if (['hit', 'early', 'slow'].includes(g.phase) && g.t > 1.5) next();
    g.fall = g.phase === 'hit' ? Math.min(1, g.fall + dt * 3) : g.fall;
    g.recoil = Math.max(0, g.recoil - dt * 3); g.boot = Math.max(0, g.boot - dt);
  };
  g.down = () => {
    if (g.over) return;
    if (g.phase === 'wait') {
      g.phase = 'early'; g.t = 0; g.results.push(0); g.boot = 1; sfx.bang(); sfx.bad(); buzz([30, 40, 30]);
      J.shake(10); J.dust(w * 0.27, ground, 10); J.pop(w * 0.3, h * 0.5, g.sign && g.sign !== 'DRAW!' ? `${g.sign}?!` : 'TOO EARLY', { c: PAL.clay, size: 30 });
    } else if (g.phase === 'draw') {
      const ms = Math.round(g.t * 1000); g.ms = ms; g.phase = 'hit'; g.t = 0;
      const pts = Math.max(0, 600 - ms); g.score += pts; g.results.push(pts);
      sfx.bang(); sfx.glass(); buzz(25); J.shake(8, 0.2); J.flash('#fff6d0', 0.12);
      J.burst(w * 0.76, ground - h * 0.16, { n: 22, colors: ['#b08a50', '#7a5236', PAL.cream], speed: 260 });
      J.pop(w * 0.5, h * 0.36, `${(ms / 1000).toFixed(3)}s`, { c: ms < 250 ? PAL.gold : PAL.cream, size: 44 });
      if (ms < 250) J.pop(w * 0.5, h * 0.44, ms < 200 ? 'LIGHTNING' : 'QUICK!', { c: PAL.gold, size: 24 });
    }
  };
  g.draw = (ctx) => {
    desert(ctx, w, h, { horizon: 0.62, seed: 11 });
    // Main Street: storefronts on the horizon
    ctx.fillStyle = '#9c5a3c';
    const fronts = [[0.02, 0.1, 0.12], [0.14, 0.13, 0.16], [0.82, 0.12, 0.17], [0.9, 0.16, 0.11]];
    for (const [fx, fw, fh] of fronts) { ctx.fillStyle = '#8a4b30'; ctx.fillRect(fx * w, h * 0.62 - fh * h, fw * w, fh * h); ctx.fillStyle = '#6a3622'; ctx.fillRect(fx * w, h * 0.62 - fh * h, fw * w, 6); ctx.fillStyle = '#2a1a10'; ctx.fillRect(fx * w + fw * w * 0.35, h * 0.62 - fh * h * 0.45, fw * w * 0.3, fh * h * 0.45); }
    cactus(ctx, w * 0.62, h * 0.63, h * 0.07, '#4f8a5a');
    // the street, receding
    ctx.fillStyle = 'rgba(156,59,39,.12)'; ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.62); ctx.lineTo(w * 0.58, h * 0.62); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    // Calhoun holding the hankie, small in the distance
    if (ready(cal)) { const ch = h * 0.16, cw = ch * cal.naturalWidth / cal.naturalHeight; ctx.globalAlpha = 0.95; ctx.drawImage(cal, w * 0.5 - cw / 2, h * 0.63 - ch, cw, ch); ctx.globalAlpha = 1; }
    const p = plan[Math.min(g.round, ROUNDS - 1)];
    // the hankie: up while waiting, dropped on DRAW
    const hx = w * 0.5 + h * 0.035, hy = g.phase === 'draw' || g.phase === 'hit' ? h * 0.6 : h * 0.47 + Math.sin(g.t * 3) * 2;
    ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 12, hy + 3); ctx.lineTo(hx + 4, hy + 14); ctx.fill();
    // the foe (a cutout on a stake) on the right
    ctx.save(); ctx.translate(w * 0.76, ground); ctx.rotate(ease.out(g.fall) * 1.35);
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(-3, -10, 6, 14);
    ctx.fillStyle = p.foe.body; roundRect(ctx, -h * 0.05, -h * 0.2, h * 0.1, h * 0.17, 8); ctx.fill();
    ctx.fillStyle = '#e8c49a'; ctx.beginPath(); ctx.arc(0, -h * 0.235, h * 0.04, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(-h * 0.025, -h * 0.225, h * 0.05, h * 0.008); // mustache
    ctx.fillStyle = p.foe.hat; ctx.beginPath(); ctx.ellipse(0, -h * 0.265, h * 0.065, h * 0.012, 0, 0, TAU); ctx.fill(); ctx.fillRect(-h * 0.03, -h * 0.305, h * 0.06, h * 0.04);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; ctx.strokeRect(-h * 0.05, -h * 0.2, h * 0.1, h * 0.17);
    if (g.phase === 'hit') { ctx.fillStyle = '#1d130c'; ctx.beginPath(); ctx.arc(-h * 0.005, -h * 0.15, 5, 0, TAU); ctx.fill(); }
    ctx.restore();
    // you, on the left, three-quarter back
    const drawn = g.phase === 'hit' || g.phase === 'early';
    cowpoke(ctx, me.head, w * 0.27, ground, h * 0.3, me.color, { arm: drawn ? 0.05 + g.recoil * 0.4 : 1.25, gun: true, bob: Math.sin(g.t * 2) * 1.5, lean: g.boot ? -0.08 : 0 });
    if (g.phase === 'hit' && g.t < 0.12) { ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(w * 0.27 + h * 0.15, ground - h * 0.225, 16, 0, TAU); ctx.fill(); }
    if (g.boot > 0) { ctx.fillStyle = PAL.clay; ctx.font = '22px Anton, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('OW', w * 0.33, ground + 8 - (1 - g.boot) * 30); }
    // the sign
    if (g.sign) {
      const isDraw = g.sign === 'DRAW!', k = isDraw ? ease.back(Math.min(1, g.t / 0.15)) : 1;
      ctx.save(); ctx.translate(w / 2, h * 0.24); ctx.scale(k, k); ctx.rotate(-0.04);
      ctx.fillStyle = isDraw ? PAL.clay : '#6b4426'; roundRect(ctx, -w * 0.36, -h * 0.065, w * 0.72, h * 0.13, 10); ctx.fill();
      ctx.fillStyle = PAL.cream; ctx.font = `${Math.round(h * 0.085)}px Anton, Impact, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g.sign, 0, 4);
      ctx.restore();
    } else if (g.phase === 'wait' || g.phase === 'ready') {
      { const label = (g.phase === 'ready' ? `vs ${p.foe.name}` : 'steady…').toUpperCase(); ctx.font = `600 ${Math.round(h * 0.018)}px "JetBrains Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width + 26, ty = h * 0.24; ctx.fillStyle = 'rgba(29,19,12,.82)'; roundRect(ctx, w / 2 - tw / 2, ty - 14, tw, 28, 14); ctx.fill(); ctx.fillStyle = PAL.cream; ctx.fillText(label, w / 2, ty + 1); }
    }
    // the duel tally
    for (let i = 0; i < ROUNDS; i++) { const x = w / 2 + (i - 2) * 26, y = h * 0.93, v = g.results[i]; ctx.fillStyle = v === undefined ? 'rgba(29,19,12,.18)' : v > 0 ? PAL.gold : PAL.clay; ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill(); }
  };
  return g;
}
