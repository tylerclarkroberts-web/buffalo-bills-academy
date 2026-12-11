// Quick Draw: five duels on Main Street. Calhoun holds the hankie; when the sign says DRAW, tap. Tap on a decoy
// (DRAWERS, DRAMA…) or too early and you shoot your own boot. Each duel is worth up to 600 (600 minus your ms).
import { paintBg } from '../p5/art.js';
import { PAL, TAU, rng, desert, cowpoke, ease, sfx, buzz, cactus, plate, star } from '../kit.js';
import { shout, ransom } from '../p5/style.js';
import { calhoun } from '../p5/calhoun.js';

const ROUNDS = 5, WINDOW = 1.0;
const DECOYS = ['DRAWERS', 'DRAMA', 'DRAWL', 'DRY', 'BRAWL', 'DRAPE'];
const FOES = [
  { name: 'Cardboard Clem', body: '#e5161d', hat: '#0b0b0d' },
  { name: 'The Foreman (cutout)', body: '#ffffff', hat: '#0b0b0d' },
  { name: 'Tumbleweed Pete', body: '#ff9f1c', hat: '#0b0b0d' },
  { name: 'Mustache Mazode', body: '#17d6e6', hat: '#0b0b0d' },
  { name: 'Big Iron Irene', body: '#e5161d', hat: '#0b0b0d' },
];

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const plan = Array.from({ length: ROUNDS }, (_, i) => ({ wait: 1.3 + r() * 2.2, decoy: i >= 2 && r() < 0.6 ? { at: 0.5 + r() * 0.6, word: DECOYS[Math.floor(r() * DECOYS.length)] } : null, foe: FOES[i] }));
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
      J.burst(w * 0.76, ground - h * 0.16, { n: 22, colors: [PAL.ink, PAL.cream, PAL.red], speed: 260 });
      J.pop(w * 0.5, h * 0.36, `${(ms / 1000).toFixed(3)}s`, { c: ms < 250 ? PAL.gold : PAL.cream, size: 44 });
      if (ms < 250) J.pop(w * 0.5, h * 0.44, ms < 200 ? 'LIGHTNING' : 'QUICK!', { c: PAL.gold, size: 24 });
    }
  };
  g.draw = (ctx) => {
    if (!paintBg(ctx, 'quickdraw', w, h, { fy: 0.45, dim: 0.08 })) {
      desert(ctx, w, h, { horizon: 0.62, seed: 11, kind: 'town', sunX: 0.5 });
      // the street, receding: white perspective rails into the sun
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.46, h * 0.62); ctx.lineTo(w * 0.08, h); ctx.moveTo(w * 0.54, h * 0.62); ctx.lineTo(w * 0.92, h); ctx.stroke();
      cactus(ctx, w * 0.64, h * 0.63, h * 0.07);
    }
    // Calhoun holding the hankie, small in the distance
    calhoun(ctx, w * 0.5, h * 0.63, h * 0.11, 'point', { t: g.t });
    const p = plan[Math.min(g.round, ROUNDS - 1)];
    // the hankie: up while waiting, dropped on DRAW
    const hx = w * 0.5 + h * 0.035, hy = g.phase === 'draw' || g.phase === 'hit' ? h * 0.6 : h * 0.47 + Math.sin(g.t * 3) * 2;
    ctx.fillStyle = '#fff1cb'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + 12, hy + 3); ctx.lineTo(hx + 4, hy + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c99b70'; ctx.beginPath(); ctx.moveTo(hx + 5, hy + 3); ctx.lineTo(hx + 12, hy + 3); ctx.lineTo(hx + 4, hy + 14); ctx.fill();
    // the foe (a cutout on a stake) on the right
    ctx.save(); ctx.translate(w * 0.76, ground); ctx.rotate(ease.out(g.fall) * 1.35);
    // A painted cutout with visible wood and a hard evening rim.
    const fw = h * 0.1;
    ctx.fillStyle = '#382132'; ctx.fillRect(-3, -10, 6, 14);
    ctx.fillStyle = '#d69159'; ctx.fillRect(-3, -10, 1.5, 14);
    const body = () => { ctx.beginPath(); ctx.moveTo(-fw * 0.5, -h * 0.03); ctx.lineTo(-fw * 0.6, -h * 0.2); ctx.lineTo(fw * 0.6, -h * 0.2); ctx.lineTo(fw * 0.5, -h * 0.03); ctx.closePath(); ctx.moveTo(0, -h * 0.275); ctx.arc(0, -h * 0.235, h * 0.042, 0, TAU); };
    ctx.strokeStyle = '#ffd6a0'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; body(); ctx.stroke();
    ctx.fillStyle = '#21192c'; ctx.fill();
    ctx.fillStyle = '#554358'; ctx.beginPath();
    ctx.moveTo(-fw * 0.57, -h * 0.197); ctx.lineTo(fw * 0.14, -h * 0.197);
    ctx.lineTo(-fw * 0.28, -h * 0.03); ctx.lineTo(-fw * 0.49, -h * 0.03);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.foe.body; ctx.beginPath(); ctx.moveTo(-fw * 0.6, -h * 0.15); ctx.lineTo(fw * 0.6, -h * 0.19); ctx.lineTo(fw * 0.6, -h * 0.16); ctx.lineTo(-fw * 0.6, -h * 0.12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PAL.red; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * h * 0.006, -h * 0.24); ctx.lineTo(sd * h * 0.032, -h * 0.248); ctx.lineTo(sd * h * 0.026, -h * 0.232); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#35283a'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-h * 0.035, -h * 0.274); ctx.lineTo(-h * 0.026, -h * 0.313);
    ctx.lineTo(h * 0.018, -h * 0.318); ctx.lineTo(h * 0.032, -h * 0.274); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a56654'; ctx.fillRect(-h * 0.028, -h * 0.282, h * 0.056, h * 0.006);
    ctx.fillStyle = PAL.ink; ctx.strokeStyle = '#ffd6a0';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.272, h * 0.07, h * 0.012, 0, 0, TAU); ctx.fill(); ctx.stroke();
    if (g.phase === 'hit') { ctx.fillStyle = PAL.cream; ctx.beginPath(); ctx.arc(-h * 0.005, -h * 0.13, 6, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(-h * 0.005, -h * 0.13, 3, 0, TAU); ctx.fill(); }
    ctx.restore();
    // you, on the left, three-quarter back
    const drawn = g.phase === 'hit' || g.phase === 'early';
    cowpoke(ctx, me.head, w * 0.27, ground, h * 0.3, me.color, { arm: drawn ? 0.05 + g.recoil * 0.4 : 1.25, gun: true, bob: Math.sin(g.t * 2) * 1.5, lean: g.boot ? -0.08 : 0 });
    if (g.phase === 'hit' && g.t < 0.12) {
      const x = w * 0.27 + h * 0.15, y = ground - h * 0.225;
      ctx.fillStyle = '#ff9d45'; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2;
      star(ctx, x, y, 22, 8, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6d0'; star(ctx, x, y, 15, 5, 4); ctx.fill();
    }
    if (g.boot > 0) { ctx.fillStyle = PAL.clay; ctx.font = '22px Anton, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('OW', w * 0.33, ground + 8 - (1 - g.boot) * 30); }
    // the sign
    if (g.sign) {
      const isDraw = g.sign === 'DRAW!', k = isDraw ? ease.back(Math.min(1, g.t / 0.15)) : 1;
      ctx.save(); ctx.translate(w / 2, h * 0.24); ctx.scale(k, k); ctx.rotate(-0.04);
      if (isDraw) { ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.moveTo(-w * 0.42, -h * 0.07); ctx.lineTo(w * 0.44, -h * 0.085); ctx.lineTo(w * 0.4, h * 0.075); ctx.lineTo(-w * 0.44, h * 0.065); ctx.closePath(); ctx.fill(); ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.moveTo(-w * 0.39, -h * 0.055); ctx.lineTo(w * 0.41, -h * 0.07); ctx.lineTo(w * 0.37, h * 0.06); ctx.lineTo(-w * 0.41, h * 0.05); ctx.closePath(); ctx.fill(); shout(ctx, g.sign, 0, 0, h * 0.1, { fill: PAL.cream, shadow: PAL.ink, rot: 0 }); }
      else ransom(ctx, g.sign, 0, 0, h * 0.06, { seed: g.sign.length * 7 });
      ctx.restore();
    } else if (g.phase === 'wait' || g.phase === 'ready') {
      { const label = (g.phase === 'ready' ? `vs ${p.foe.name}` : 'steady…').toUpperCase(); ctx.font = `600 ${Math.round(h * 0.018)}px "JetBrains Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width + 26, ty = h * 0.24; plate(ctx, w / 2, ty, label, { size: Math.round(h * 0.018) }); }
    }
    // the duel tally
    for (let i = 0; i < ROUNDS; i++) { const x = w / 2 + (i - 2) * 26, y = h * 0.93, v = g.results[i]; ctx.save(); ctx.translate(x, y); ctx.rotate(0.785); ctx.fillStyle = PAL.ink; ctx.fillRect(-9, -9, 18, 18); ctx.fillStyle = v === undefined ? '#2a2a30' : v > 0 ? PAL.cream : PAL.red; ctx.fillRect(-6, -6, 12, 12); ctx.restore(); }
  };
  return g;
}
