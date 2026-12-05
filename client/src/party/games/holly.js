// Shoot Your Shot: the barn dance. Holly's by the hay bales. Three times she glances over and you pick a line (charm
// points, some lines better than others); in between, tap on the beat to dance (good taps = points). Her heart meter
// climbs… and then she walks off anyway, with a different excuse every time. Unless you are Breiden: a guitar drops
// from the rafters, you strum "Dear Holly", her meter goes off the chart, she swoons. Score = charm points; who wins
// is settled on the server (Breiden, by his account, or nobody).
import { PAL, TAU, rng, roundRect, sfx, buzz, clamp, offscreen, plate, meter, cowpoke, heart } from '../kit.js';
import { holly, guitar } from './art.js';

const SECS = 25, BEAT = 0.5;
const LINES = [
  [['Nice boots.', 140], ['Do you come here often?', 60], ['I own a bug.', 100]],
  [['Wanna see my Barn?', 90], ['You dance like a tumbleweed. In a good way.', 150], ['I can lasso a beetle.', 110]],
  [['My bug is level six.', 120], ['Save me a dance?', 160], ['I won a mini game once.', 80]],
];
export const EXITS = ['She has to go feed her horse.', 'Her ride is here. It is a horse.', 'She just remembered she has a boyfriend in Provo.', 'She went to get punch. Twenty minutes ago.', 'She is "just going to the bathroom."', 'She left with the fiddle player.'];

export function create({ w, h, seed, me, juice: J, world = {} }) {
  const r = rng(seed);
  const breiden = !!world.breiden;
  const g = { score: 0, over: false, time: SECS, t: 0, love: 0.08, phase: 'dance', round: 0, cards: null, choice: null, mood: 'idle', beats: [], streak: 0, hollyX: w * 0.66, exit: EXITS[Math.floor(r() * EXITS.length)], guitarY: -120, strum: 0, sung: 0, notes: [], said: null, saidT: 0 };
  const floorY = h * 0.66;
  const cardAt = [3.5, 10.5, 17.5];
  const endAt = SECS - 4.5;
  let bg = null;
  let nextBeat = 0.6;
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    g.strum = Math.max(0, g.strum - dt * 3); g.saidT = Math.max(0, g.saidT - dt);
    for (const n of g.notes) { n.t += dt; n.x += n.vx * dt; n.y -= 40 * dt; }
    g.notes = g.notes.filter((n) => n.t < 2);
    if (breiden) {
      // the guitar drops in at 1.2 s; from then on every strum is a line of the song
      if (g.t > 1.2) g.guitarY = Math.min(0, g.guitarY + dt * 420);
      if (g.phase === 'dance' && g.t > 1.6) { g.phase = 'song'; J.pop(w / 2, h * 0.3, 'BREIDEN GETS A GUITAR', { c: PAL.gold, size: 28, life: 1.6 }); sfx.fanfare(); buzz([30, 40, 30]); }
      if (g.phase === 'song') { g.love = clamp(g.love + dt * 0.05, 0, 1.2); g.mood = g.love > 0.6 ? 'swoon' : 'smile'; }
      if (g.t > endAt && g.phase !== 'won') { g.phase = 'won'; g.love = 1.2; g.mood = 'swoon'; g.score = Math.max(g.score, 2600); sfx.win(); buzz([40, 60, 80]); J.pop(w / 2, h * 0.24, 'SHE SWOONS', { c: '#ff7eb6', size: 40, life: 2 }); J.burst(g.hollyX, floorY - 120, { n: 40, colors: ['#ff7eb6', '#ff4d6d', '#fff'], shape: 'heart', size: 12, speed: 320, gravity: 80, life: 1.6 }); }
      return;
    }
    // beats to tap while dancing
    if (g.phase === 'dance') { nextBeat -= dt; if (nextBeat <= 0) { g.beats.push({ t: 0, hit: false }); nextBeat += BEAT * (r() < 0.2 ? 2 : 1); } }
    for (const b of g.beats) b.t += dt;
    for (const b of g.beats) if (!b.hit && !b.miss && b.t > 1.05) { b.miss = true; g.streak = 0; }
    g.beats = g.beats.filter((b) => b.t < 1.3);
    if (g.round < 3 && g.t >= cardAt[g.round] && g.phase === 'dance') { g.phase = 'line'; g.cards = LINES[g.round]; g.mood = 'idle'; sfx.chirp(); }
    if (g.phase === 'line' && g.t >= cardAt[g.round] + 3.2) pickLine(-1);
    if (g.t > endAt && g.phase !== 'gone') { g.phase = 'gone'; g.mood = 'leaving'; sfx.lose(); buzz([50, 50, 80]); J.pop(w / 2, h * 0.28, 'SHE WALKED OFF', { c: PAL.cream, size: 32, life: 2.4 }); }
    if (g.phase === 'gone') { g.hollyX += dt * 120; g.love = Math.max(0, g.love - dt * 0.4); }
    else g.mood = g.saidT > 0 ? g.mood : g.love > 0.5 ? 'smile' : 'idle';
  };
  const pickLine = (i) => {
    if (g.phase !== 'line') return;
    const opts = g.cards; const pick = i >= 0 ? opts[i] : null;
    const pts = pick ? pick[1] : 0;
    g.score += pts; g.love = clamp(g.love + pts / 900, 0, 0.9);
    g.said = pick ? pick[0] : '…'; g.saidT = 1.8; g.mood = pts >= 140 ? 'smile' : pts >= 100 ? 'idle' : 'bored';
    if (pick) { sfx.coin(); J.pop(w * 0.3, floorY - 200, `+${pts} charm`, { c: '#ff7eb6', size: 22 }); J.burst(g.hollyX, floorY - 140, { n: 6, colors: ['#ff7eb6', '#ff4d6d'], shape: 'heart', size: 9, speed: 120, gravity: 60 }); }
    else { sfx.bad(); }
    g.round += 1; g.cards = null; g.phase = 'dance';
  };
  const strum = () => {
    g.strum = 1; g.sung += 1; g.score = Math.min(3000, g.score + 90); g.love = clamp(g.love + 0.04, 0, 1.2);
    const notes = [523, 587, 659, 784, 880]; sfx.puff(g.sung % 4);
    for (let i = 0; i < 2; i++) g.notes.push({ x: w * 0.32 + (Math.random() - 0.5) * 30, y: floorY - 150, vx: 30 + Math.random() * 50, t: 0, k: Math.floor(Math.random() * 2) });
    J.burst(g.hollyX, floorY - 140, { n: 3, colors: ['#ff7eb6', '#ff4d6d'], shape: 'heart', size: 10, speed: 140, gravity: 40 });
    buzz(8); void notes;
  };
  g.down = (x, y) => {
    if (breiden) { if (g.phase === 'song') strum(); return; }
    if (g.phase === 'line') { for (let i = 0; i < 3; i++) { const cy = h * 0.5 + i * 64; if (y > cy - 28 && y < cy + 28) return pickLine(i); } return; }
    if (g.phase === 'dance') {
      const b = g.beats.find((q) => !q.hit && !q.miss && Math.abs(q.t - 0.9) < 0.16);
      if (b) { b.hit = true; g.streak += 1; const pts = 30 + Math.min(5, g.streak) * 6; g.score += pts; g.love = clamp(g.love + 0.012, 0, 0.9); sfx.step(); buzz(5); J.ring(w / 2, h * 0.86, '#ff7eb6', 30); }
      else { g.streak = 0; sfx.tap(); }
    }
  };
  g.key = (k, down) => { if (!down) return; if (k >= '1' && k <= '3') pickLine(Number(k) - 1); if (k === ' ') g.down(w / 2, h * 0.86); };

  g.draw = (ctx) => {
    bg ||= offscreen(w, h, (x) => {
      // inside the barn at night: plank walls, rafters, a loft, hay bales, the band on a stage in the back
      const wall = x.createLinearGradient(0, 0, 0, floorY); wall.addColorStop(0, '#2b1810'); wall.addColorStop(1, '#5c3420'); x.fillStyle = wall; x.fillRect(0, 0, w, floorY);
      const rr = rng(4); for (let px = 0; px < w; px += 26) { x.fillStyle = `rgba(${rr() < 0.5 ? '0,0,0' : '255,200,150'},${0.04 + rr() * 0.06})`; x.fillRect(px, 0, 26, floorY); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(px, 0, 1.5, floorY); }
      x.fillStyle = '#24130b'; for (const rx of [0.15, 0.5, 0.85]) { x.beginPath(); x.moveTo(w * rx - 80, 0); x.lineTo(w * rx, h * 0.12); x.lineTo(w * rx + 80, 0); x.lineTo(w * rx + 70, 0); x.lineTo(w * rx, h * 0.1); x.lineTo(w * rx - 70, 0); x.fill(); }
      x.fillStyle = '#3a2114'; x.fillRect(0, h * 0.12, w, 8);
      // the band: silhouettes with a fiddle and a bass under a warm spot
      const sp = x.createRadialGradient(w * 0.3, h * 0.42, 10, w * 0.3, h * 0.42, w * 0.45); sp.addColorStop(0, 'rgba(255,190,110,.35)'); sp.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = sp; x.fillRect(0, 0, w, floorY);
      x.fillStyle = '#4a2a18'; x.fillRect(0, h * 0.5, w * 0.6, h * 0.04);
      x.fillStyle = '#160c07'; for (const [bx, bh] of [[0.12, 1], [0.27, 1.1], [0.44, 0.95]]) { const cx = w * bx, base = h * 0.5; x.beginPath(); x.arc(cx, base - 64 * bh, 9, 0, TAU); x.fill(); x.beginPath(); x.ellipse(cx, base - 70 * bh, 15, 3, 0, 0, TAU); x.fill(); x.fillRect(cx - 7, base - 72 * bh, 14, 6); roundRect(x, cx - 11, base - 54 * bh, 22, 54 * bh, 7); x.fill(); }
      x.save(); x.translate(w * 0.27 + 14, h * 0.5 - 40); x.rotate(-0.2); x.beginPath(); x.ellipse(0, 0, 13, 22, 0, 0, TAU); x.fill(); x.fillRect(-2, -56, 4, 40); x.restore();
      // floor: polished boards in perspective
      const fl = x.createLinearGradient(0, floorY, 0, h); fl.addColorStop(0, '#8a5530'); fl.addColorStop(1, '#5d361c'); x.fillStyle = fl; x.fillRect(0, floorY, w, h - floorY);
      for (let i = -12; i <= 12; i++) { x.strokeStyle = 'rgba(40,20,8,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(w / 2 + i * 14, floorY); x.lineTo(w / 2 + i * 70, h); x.stroke(); }
      const shine = x.createRadialGradient(w * 0.6, floorY + 40, 10, w * 0.6, floorY + 40, w * 0.6); shine.addColorStop(0, 'rgba(255,210,150,.25)'); shine.addColorStop(1, 'rgba(255,210,150,0)'); x.fillStyle = shine; x.fillRect(0, floorY, w, h - floorY);
      // hay bales by the wall
      for (const [bx, by, bs] of [[w * 0.86, floorY + 8, 1], [w * 0.95, floorY - 22, 0.8], [w * 0.05, floorY + 14, 0.9]]) { const bw = 70 * bs, bh = 38 * bs; const hg = x.createLinearGradient(0, by - bh, 0, by); hg.addColorStop(0, '#f1d27c'); hg.addColorStop(1, '#c49a3e'); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(bx - bw / 2 + 4, by - 2, bw, 6); x.fillStyle = hg; roundRect(x, bx - bw / 2, by - bh, bw, bh, 5); x.fill(); x.strokeStyle = 'rgba(120,80,20,.6)'; x.lineWidth = 1; for (let k = 0; k < 10; k++) { x.beginPath(); x.moveTo(bx - bw / 2 + 4 + rr() * (bw - 8), by - bh + 3); x.lineTo(bx - bw / 2 + 4 + rr() * (bw - 8), by - 3); x.stroke(); } x.fillStyle = '#8a5a20'; x.fillRect(bx - bw * 0.25, by - bh, 3, bh); x.fillRect(bx + bw * 0.2, by - bh, 3, bh); }
    });
    ctx.drawImage(bg, 0, 0, w, h);
    // string lights sway with bokeh glow
    for (let row = 0; row < 2; row++) {
      const y0 = h * (0.14 + row * 0.06), sag = 26 + row * 10;
      ctx.strokeStyle = 'rgba(20,10,5,.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-10, y0); ctx.quadraticCurveTo(w / 2, y0 + sag + Math.sin(g.t) * 3, w + 10, y0); ctx.stroke();
      for (let k = 0; k < 11; k++) { const t = (k + 0.5) / 11, lx = t * (w + 20) - 10, ly = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag + Math.sin(g.t) * 3) + t * t * y0 + 6; const tw = 0.75 + Math.sin(g.t * 3 + k * 1.7 + row) * 0.25; const col = ['255,214,120', '255,140,170', '160,220,255'][(k + row) % 3];
        const gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, 22); gl.addColorStop(0, `rgba(${col},${0.7 * tw})`); gl.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lx, ly, 22, 0, TAU); ctx.fill(); ctx.fillStyle = `rgba(255,250,235,${tw})`; ctx.beginPath(); ctx.arc(lx, ly, 2.8, 0, TAU); ctx.fill(); }
    }
    // Holly and you
    const dance = g.phase === 'dance' || g.phase === 'song' ? Math.sin(g.t * TAU / (BEAT * 2)) : 0;
    holly(ctx, g.hollyX, floorY + 46, 190, { t: g.t, mood: g.mood, look: g.phase === 'gone' ? 1 : -0.8, sway: dance });
    cowpoke(ctx, me.head, w * 0.3, floorY + 60, 170, me.color, { legs: dance * 1.2, arm: breiden ? 0.6 : 1.4 + dance * 0.3, bob: Math.abs(dance) * -3, lean: dance * 0.05 });
    if (breiden) guitar(ctx, w * 0.34, floorY - 10 + g.guitarY, 92, -0.8, g.strum);
    // what you said / what she does
    if (g.saidT > 0 && g.said) bubble(ctx, w * 0.3, floorY - 200, g.said);
    if (g.phase === 'gone') bubble(ctx, w * 0.5, h * 0.36, g.exit, true);
    // music notes
    for (const n of g.notes) { ctx.globalAlpha = 1 - n.t / 2; ctx.fillStyle = PAL.gold; ctx.font = '28px serif'; ctx.textAlign = 'center'; ctx.fillText(n.k ? '♪' : '♫', n.x, n.y); ctx.globalAlpha = 1; }
    if (breiden && g.phase === 'song') { ctx.save(); ctx.font = '30px Rye, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = PAL.ink; ctx.strokeText('♪ Dear Holly ♪', w / 2, h * 0.22); const tg = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.23); tg.addColorStop(0, '#ffe39a'); tg.addColorStop(1, PAL.gold2); ctx.fillStyle = tg; ctx.fillText('♪ Dear Holly ♪', w / 2, h * 0.22); ctx.restore(); }
    // her heart meter
    const hx = g.hollyX + 52, hy = floorY - 150;
    ctx.save(); ctx.translate(hx, hy); const k = clamp(g.love, 0, 1.2);
    ctx.fillStyle = 'rgba(29,19,12,.6)'; heart(ctx, 0, 0, 40); ctx.fill();
    ctx.save(); heart(ctx, 0, 0, 36); ctx.clip(); const lg = ctx.createLinearGradient(0, 18, 0, -18); lg.addColorStop(0, '#ff4d6d'); lg.addColorStop(1, '#ff9ec2'); ctx.fillStyle = lg; ctx.fillRect(-20, 18 - 36 * Math.min(1, k), 40, 40); ctx.restore();
    if (g.phase === 'gone') { ctx.strokeStyle = PAL.cream; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-2, -14); ctx.lineTo(4, -4); ctx.lineTo(-3, 4); ctx.lineTo(3, 14); ctx.stroke(); }
    ctx.restore();
    // the line cards
    if (g.phase === 'line' && g.cards) {
      ctx.save(); ctx.fillStyle = 'rgba(15,8,4,.45)'; ctx.fillRect(0, h * 0.4, w, h * 0.6); ctx.restore();
      plate(ctx, w / 2, h * 0.43, 'She glanced over. Say something.', { size: 13, bg: 'rgba(212,61,130,.9)' });
      g.cards.forEach(([txt], i) => {
        const cy = h * 0.5 + i * 64, cw = w * 0.86;
        ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.3)'; roundRect(ctx, (w - cw) / 2 + 2, cy - 24 + 4, cw, 48, 14); ctx.fill();
        const cg = ctx.createLinearGradient(0, cy - 24, 0, cy + 24); cg.addColorStop(0, '#fffaf0'); cg.addColorStop(1, '#f1e4cc'); ctx.fillStyle = cg; roundRect(ctx, (w - cw) / 2, cy - 24, cw, 48, 14); ctx.fill();
        ctx.fillStyle = PAL.ink; ctx.font = '700 15px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(`“${txt}”`, (w - cw) / 2 + 44, cy);
        ctx.fillStyle = '#d43d82'; ctx.beginPath(); ctx.arc((w - cw) / 2 + 22, cy, 12, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '700 13px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), (w - cw) / 2 + 22, cy + 0.5);
        ctx.restore();
      });
      meter(ctx, w * 0.07, h * 0.5 + 3 * 64 - 12, w * 0.86, 6, 1 - (g.t - cardAt[Math.min(2, g.round)]) / 3.2, { color: '#ff7eb6' });
    }
    // the beat lane while dancing
    if (g.phase === 'dance') {
      const ly = h * 0.86;
      ctx.save(); ctx.fillStyle = 'rgba(15,8,4,.55)'; roundRect(ctx, 14, ly - 26, w - 28, 52, 26); ctx.fill();
      ctx.strokeStyle = '#ff7eb6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w / 2, ly, 20, 0, TAU); ctx.stroke();
      for (const b of g.beats) { const x = w / 2 + (0.9 - b.t) * 260; if (b.hit) continue; ctx.globalAlpha = b.miss ? 0.3 : 1; ctx.fillStyle = '#ff7eb6'; heart(ctx, x, ly, 22); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.fillStyle = PAL.cream; ctx.font = '700 11px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('TAP ON THE BEAT', 30, ly - 32);
      ctx.restore();
    }
    if (breiden && g.phase === 'song') plate(ctx, w / 2, h * 0.88, 'Tap to strum', { size: 14, bg: 'rgba(201,138,27,.92)' });
  };
  function bubble(ctx, x, y, text, wide = false) {
    ctx.save(); ctx.font = '700 14px Inter, sans-serif';
    const maxW = wide ? w * 0.8 : w * 0.56, words = text.split(' '), lines = []; let cur = '';
    for (const wd of words) { const t2 = cur ? `${cur} ${wd}` : wd; if (ctx.measureText(t2).width > maxW - 24) { lines.push(cur); cur = wd; } else cur = t2; } lines.push(cur);
    const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 28), bh = lines.length * 19 + 18;
    const bx = clamp(x - bw / 2, 10, w - bw - 10);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; roundRect(ctx, bx + 2, y - bh + 4, bw, bh, 14); ctx.fill();
    ctx.fillStyle = '#fffaf0'; roundRect(ctx, bx, y - bh, bw, bh, 14); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 8, y - 1); ctx.lineTo(x + 8, y - 1); ctx.lineTo(x, y + 12); ctx.fill();
    ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, y - bh + 10 + i * 19));
    ctx.restore();
  }
  return g;
}
