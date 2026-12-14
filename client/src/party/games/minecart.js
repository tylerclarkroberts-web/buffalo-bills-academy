// Acid Express: a runaway cart on three tracks down the Acid Mines. Tap the left or right half (or swipe) to switch
// track. Nuggets 10, gems 50. A rock wrecks your streak and slows you down; purple acid eats 30 points. Faster and
// faster. The course is laid out by distance from the seed, so everybody rides the same mine.
import { trackCamera, polygon } from '../retro/minigameScene.js';
import { PAL, TAU, rng, sfx, buzz, clamp } from '../kit.js';

const SECS = 30;

export function create({ w, h, seed, me, juice: J }) {
  const r = rng(seed);
  const lanesX = [w * 0.2, w * 0.5, w * 0.8];
  // Course: one row every 90 world px; each row has things on some tracks. Never three blocked tracks.
  const rows = [];
  for (let i = 0; i < 400; i++) {
    const row = [null, null, null];
    if (i > 3) {
      const roll = r();
      if (roll < 0.42) { const a = Math.floor(r() * 3); row[a] = 'rock'; if (r() < 0.3 + i / 800) row[(a + 1 + Math.floor(r() * 2)) % 3] = r() < 0.5 ? 'rock' : 'acid'; }
      else if (roll < 0.55) row[Math.floor(r() * 3)] = 'acid';
      for (let k = 0; k < 3; k++) if (!row[k] && r() < 0.32) row[k] = r() < 0.08 ? 'gem' : 'nug';
    }
    rows.push(row);
  }
  const g = { score: 0, over: false, time: SECS, label: 'points', t: 0, d: 0, speed: 260, lane: 1, x: lanesX[1], hitT: 0, streak: 0, done: new Set(), sparks: 0, swipe: null };
  const cartY = h * 0.78, ROW = 90;
  g.update = (dt) => {
    g.t += dt; g.time = Math.max(0, SECS - g.t); if (g.time <= 0) { g.over = true; return; }
    const target = 260 + g.t * 14; g.speed += (target * (g.hitT > 0 ? 0.45 : 1) - g.speed) * Math.min(1, dt * 3);
    g.d += g.speed * dt; g.hitT = Math.max(0, g.hitT - dt);
    g.x += (lanesX[g.lane] - g.x) * Math.min(1, dt * 16);
    // what is under the cart now
    const ri = Math.round(g.d / ROW) + 2;
    const row = rows[ri]; const k = `${ri}`;
    if (row && Math.abs(g.d - (ri - 2) * ROW) < 18) {
      const cur = Math.round((g.x - lanesX[0]) / (lanesX[1] - lanesX[0]));
      const thing = row[cur], key = `${ri}:${cur}`;
      if (thing && !g.done.has(key)) {
        g.done.add(key);
        if (thing === 'nug' || thing === 'gem') { const pts = thing === 'gem' ? 50 : 10; g.streak += 1; g.score += pts; sfx.coin(); J.burst(g.x, cartY - 30, { n: thing === 'gem' ? 16 : 8, colors: thing === 'gem' ? ['#7ee0ff', '#fff'] : [PAL.gold, '#fff3b0'], speed: 160 }); J.pop(g.x, cartY - 60, `+${pts}`, { c: thing === 'gem' ? '#9be8ff' : PAL.gold, size: 22 }); }
        else if (thing === 'rock') { g.hitT = 1.0; g.streak = 0; sfx.thud(); buzz([40, 30, 40]); J.shake(12, 0.3); J.burst(g.x, cartY - 20, { n: 18, colors: ['#8a7a6a', '#5a4a3a', '#fff3b0'], speed: 240 }); J.pop(g.x, cartY - 70, 'CLANG', { c: PAL.cream, size: 28 }); }
        else if (thing === 'acid') { g.score = Math.max(0, g.score - 30); g.streak = 0; sfx.sizzle(); buzz(30); J.flash('#b04cff', 0.12); J.burst(g.x, cartY - 10, { n: 14, colors: ['#b04cff', '#e2a6ff'], speed: 140, gravity: -60 }); J.pop(g.x, cartY - 60, '−30', { c: '#d9a2ff', size: 24 }); }
      }
    }
    void k;
  };
  const shift = (d) => { const n = clamp(g.lane + d, 0, 2); if (n !== g.lane) { g.lane = n; sfx.whoosh(); buzz(6); } };
  g.down = (x, y) => { g.swipe = { x, y, t: g.t }; };
  g.up = (x, y) => { const s = g.swipe; g.swipe = null; if (!s) return; const dx = x - s.x; if (Math.abs(dx) > 30) shift(dx > 0 ? 1 : -1); else shift(x < w / 2 ? -1 : 1); };
  g.key = (k, down) => { if (!down) return; if (k === 'ArrowLeft' || k === 'a') shift(-1); if (k === 'ArrowRight' || k === 'd') shift(1); };
  const horizon = h * .29, camera = trackCamera(w, horizon, cartY);
  const near = (h - horizon) / (cartY - horizon);
  const unit = Math.min(w / 390, h / 660, 1.35);
  g.draw = (ctx) => {
    ctx.fillStyle = '#181735'; ctx.fillRect(0, 0, w, h);
    camera.strip(ctx, '#3e3459', 0, w, 0, near);
    // The walls and timber arches converge at the vanishing point.
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(w / 2, horizon); ctx.scale(side, 1);
      polygon(ctx, '#2c2351', 0, 0, w / 2, -horizon, w / 2, h - horizon);
      polygon(ctx, '#50366c', 0, 0, w / 2, -horizon, w / 2, -horizon * .5);
      ctx.restore();
    }
    for (let i = 7; i >= -1; i--) {
      const z = i * 240 - g.d % 240;
      if (z < -h * .18) continue;
      const s = camera.scale(z);
      ctx.save(); ctx.translate(w / 2, camera.y(s)); ctx.scale(s, s);
      ctx.fillStyle = '#6d3f41'; ctx.fillRect(-w * .52, -h * .86, w * 1.04, 36);
      ctx.fillStyle = '#bc7340'; ctx.fillRect(-w * .52, -h * .86, w * 1.04, 8);
      for (const side of [-1, 1]) {
        ctx.save(); ctx.scale(side, 1);
        const x = w * .45;
        ctx.fillStyle = '#321d38'; ctx.fillRect(x, -h * .86, w * .12, h * .86);
        ctx.fillStyle = '#75403c'; ctx.fillRect(x + 4, -h * .86, w * .07, h * .86);
        ctx.fillStyle = '#d98345'; ctx.fillRect(x + 4, -h * .86, 5, h * .86);
        polygon(ctx, '#b06646', x, -h * .61, x - 82, -h * .86, x - 60, -h * .86, x, -h * .68);
        ctx.fillStyle = '#ffb02c38'; ctx.beginPath(); ctx.arc(x, -h * .39, 34, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff920f'; ctx.fillRect(x - 10, -h * .39 - 15, 20, 30);
        ctx.fillStyle = '#fffbc5'; ctx.fillRect(x - 6, -h * .39 - 10, 12, 20);
        ctx.restore();
      }
      ctx.restore();
    }
    for (const lane of lanesX) {
      const rail = 21 * unit;
      for (let i = 38; i >= -10; i--) {
        const z = i * 42 - g.d % 42;
        if (z < -h * .18) continue;
        camera.strip(ctx, '#946043', lane - rail * 1.5, lane + rail * 1.5, camera.scale(z + 10), camera.scale(z));
      }
      for (const x of [lane - rail, lane + rail]) {
        camera.strip(ctx, '#191930', x - 5, x + 5, 0, near);
        camera.strip(ctx, '#99a9be', x - 3, x + 3, 0, near);
        camera.strip(ctx, '#ffeddf', x - 2, x, 0, near);
      }
    }
    const fog = ctx.createLinearGradient(0, horizon - h * .16, 0, horizon + h * .22);
    fog.addColorStop(0, '#39245300'); fog.addColorStop(.45, '#755295'); fog.addColorStop(1, '#45255200');
    ctx.fillStyle = fog; ctx.fillRect(0, 0, w, h);

    const first = Math.floor(g.d / ROW);
    for (let i = first + 15; i >= first; i--) {
      const row = rows[i], z = (i - 2) * ROW - g.d;
      if (!row || z < -h * .18) continue;
      const s = camera.scale(z);
      row.forEach((thing, lane) => {
        if (!thing || g.done.has(i + ':' + lane)) return;
        ctx.save(); ctx.translate(camera.x(lanesX[lane], s), camera.y(s)); ctx.scale(s * unit, s * unit);
        ctx.globalAlpha = clamp((1200 - z) / 500, 0, 1);
        ctx.fillStyle = '#160e2eaa'; ctx.beginPath(); ctx.ellipse(0, 4, 32, 11, 0, 0, TAU); ctx.fill();
        if (thing === 'rock') {
          polygon(ctx, '#f0dfd0', -37, 5, -31, -29, -5, -49, 26, -42, 39, -16, 36, 7, -6, 13);
          polygon(ctx, '#554e69', -33, 3, -27, -27, -5, -45, 23, -39, 35, -15, 33, 4, -6, 10);
          polygon(ctx, '#25223b', -6, 10, 0, -22, 23, -39, 35, -15, 33, 4);
          polygon(ctx, '#998897', -27, -27, -5, -45, 23, -39, 0, -22);
        } else if (thing === 'acid') {
          ctx.fillStyle = '#ac39ff'; ctx.beginPath(); ctx.ellipse(0, 0, 42, 19, 0, 0, TAU); ctx.fill();
          ctx.lineWidth = 3; ctx.strokeStyle = '#efadff'; ctx.stroke();
          ctx.fillStyle = '#240e3c'; ctx.fillRect(-12, -3, 24, 6);
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = '#eb87ff'; ctx.beginPath(); ctx.arc(k * 18 - 18, -10 - (g.t * 42 + k * 11) % 21, 5, 0, TAU); ctx.fill();
          }
        } else {
          ctx.translate(0, -22 + Math.sin(g.t * 6 + i) * 3);
          const gem = thing === 'gem';
          polygon(ctx, gem ? '#1275dc' : '#ff9d00', -21, -7, -10, -18, 11, -18, 21, -7, 0, 21);
          polygon(ctx, gem ? '#49ffff' : '#ffdf0f', -21, -7, 11, -18, 7, -4, 0, 21);
          polygon(ctx, '#fff7b1', -21, -7, -10, -18, 11, -18, 7, -10);
        }
        ctx.restore();
      });
    }

    const shake = g.hitT > 0 ? Math.sin(g.t * 60) * 3 : Math.sin(g.t * 30) * .8;
    ctx.save(); ctx.translate(g.x + shake, cartY); ctx.scale(unit, unit);
    ctx.rotate((g.x - lanesX[g.lane]) / w * .5);
    ctx.fillStyle = '#170d2dc9'; ctx.beginPath(); ctx.ellipse(0, 20, 55, 15, 0, 0, TAU); ctx.fill();
    for (const x of [-32, 18]) {
      ctx.fillStyle = '#161029'; ctx.fillRect(x, 6, 14, 23);
      ctx.fillStyle = '#75839c'; ctx.fillRect(x, 14, 14, 6);
    }
    polygon(ctx, '#231e36', -52, -30, -35, -50, 35, -50, 52, -30, 40, 17, -40, 17);
    ctx.drawImage(me.head, -39, -105, 78, 90);
    polygon(ctx, '#637599', -49, -28, 49, -28, 37, 14, -37, 14);
    polygon(ctx, '#384163', 17, -28, 49, -28, 37, 14, -5, 14);
    ctx.fillStyle = '#c3d6fa'; ctx.fillRect(-52, -30, 104, 7);
    ctx.fillStyle = me.color; ctx.fillRect(-40, 3, 80, 7);
    ctx.fillStyle = '#f9edc4'; for (const x of [-35, 0, 35]) ctx.fillRect(x - 3, -16, 6, 6);
    ctx.restore();
  };
  return g;
}
