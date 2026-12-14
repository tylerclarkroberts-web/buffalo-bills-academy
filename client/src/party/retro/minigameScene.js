// Low-resolution backdrops drawn once per run. Keep the horizon and landmarks outside
// each game's action area. Scenery uses its own random stream, independent of the course.
import { rng } from '../kit.js';

const HORIZON = {
  quickdraw: .57, tumble: .56, bottles: .56, jar: .74, smoke: .37, holly: .66, chili: .55,
  spank: .19, lasso: .15, derby: .31, cowmilk: .36, keetch: .42, whack: .21, vespa: .47,
};

export function polygon(ctx, color, ...xy) {
  ctx.beginPath();
  ctx.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// Cut stone towers, with a sunlit lip, two shaded sides and a flared base.
function mesa(ctx, x, y, w, h, night) {
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 100, h / 100);
  const [sun, red, edge, dark] = night
    ? ['#e6868a', '#954976', '#623366', '#382855']
    : ['#ffd074', '#ed7543', '#c84b38', '#893543'];
  polygon(ctx, edge, -50, 0, -26, -30, -20, -95, 20, -95, 25, -34, 52, 0);
  polygon(ctx, dark, 9, -94, 20, -95, 25, -34, 52, 0, 15, -4);
  polygon(ctx, red, -50, 0, -26, -30, -20, -95, -3, -95, -9, -24);
  polygon(ctx, red, -17, -38, 19, -27, 41, 0, 10, 0);
  polygon(ctx, sun, -25, -94, -23, -100, 15, -100, 24, -94);
  polygon(ctx, red, -25, -95, 24, -95, 22, -86, -20, -83);
  polygon(ctx, dark, 12, -95, 24, -95, 22, -86, 10, -85);
  polygon(ctx, sun, -25, -94, -14, -94, -21, -64);
  ctx.restore();
}

function cabin(ctx, x, y, s, barn, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
  const face = barn ? '#de5037' : '#fab454';
  polygon(ctx, '#784048', 0, 0, 0, -45, 46, -51, 46, -6);
  polygon(ctx, '#263153', -24, -65, 22, -71, 52, -49, 0, -43);
  polygon(ctx, face, -54, 0, -54, -44, -27, -65, 0, -44, 0, 0);
  polygon(ctx, '#351e38', -60, -42, -27, -70, 7, -42, 0, -42, -27, -62, -54, -42);
  ctx.fillStyle = '#24223c';
  ctx.fillRect(-43, -30, 31, 30); ctx.fillRect(-32, -48, 10, 10);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#342640'; ctx.fillRect(5 + 14 * i, -35 - i * 2, 9, 16);
    ctx.fillStyle = '#ffbd45'; ctx.fillRect(6 + 14 * i, -34 - i * 2, 7, 12);
  }
  if (barn) {
    ctx.fillStyle = '#bb3930'; ctx.fillRect(-42, -29, 29, 29);
    ctx.strokeStyle = '#fff4c4'; ctx.lineWidth = 3;
    ctx.strokeRect(-43, -30, 31, 30); ctx.beginPath();
    ctx.moveTo(-43, -30); ctx.lineTo(-12, 0); ctx.moveTo(-43, 0); ctx.lineTo(-12, -30); ctx.stroke();
  } else {
    ctx.fillStyle = '#ce6329'; ctx.fillRect(-53, -50, 52, 16);
    ctx.fillStyle = '#764037'; ctx.fillRect(-56, -37, 58, 5);
    ctx.fillStyle = '#ffcc76'; ctx.fillRect(-56, -37, 58, 2);
  }
  ctx.restore();
}

function fence(ctx, w, y, size) {
  ctx.save(); ctx.translate(0, y); ctx.scale(size, size);
  for (const dy of [-19, -10]) {
    ctx.fillStyle = '#804437'; ctx.fillRect(0, dy, w / size, 6);
    ctx.fillStyle = '#ffcd82'; ctx.fillRect(0, dy, w / size, 3);
  }
  for (let i = 8; i < w / size; i += 42) {
    ctx.fillStyle = '#573446'; ctx.fillRect(i, -24, 8, 26);
    ctx.fillStyle = '#da8747'; ctx.fillRect(i, -24, 5, 26);
    ctx.fillStyle = '#ffe09b'; ctx.fillRect(i, -24, 8, 2);
  }
  ctx.restore();
}

function grandstand(ctx, w, y, random) {
  ctx.save(); ctx.translate(0, y); ctx.scale(1, Math.min(1, y / 120));
  ctx.fillStyle = '#383557'; ctx.fillRect(0, -58, w, 58);
  const shirts = ['#fa534d', '#53d1da', '#ffc629', '#817ad8', '#ffeca0'];
  for (let row = 0; row < 4; row++) {
    const top = -56 + row * 14;
    for (let x = row % 2 ? 0 : 7; x < w; x += 12) {
      ctx.fillStyle = shirts[Math.floor(random() * shirts.length)]; ctx.fillRect(x, top + 4, 9, 7);
      ctx.fillStyle = random() < .5 ? '#f4b783' : '#b46851'; ctx.fillRect(x + 2, top, 5, 5);
      ctx.fillStyle = '#31263e'; ctx.fillRect(x + 1, top, 8, 2);
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = (i + .25) * w / 6;
    ctx.fillStyle = '#372343'; ctx.fillRect(x, -86, 2, 30);
    polygon(ctx, shirts[i % shirts.length], x + 2, -86, x + 21, -80, x + 2, -74);
  }
  ctx.fillStyle = '#221d43'; ctx.fillRect(0, -10, w, 10);
  ctx.fillStyle = '#ffda67'; ctx.fillRect(0, -11, w, 3);
  ctx.restore();
}

function skyline(ctx, w, y, id, random) {
  const night = id === 'smoke' || id === 'holly', sunset = id === 'tumble' || id === 'cowmilk';
  const grad = ctx.createLinearGradient(0, 0, 0, y);
  grad.addColorStop(0, night ? '#20194f' : sunset ? '#6851b7' : '#2467d7');
  grad.addColorStop(.65, night ? '#55449e' : sunset ? '#ff8465' : '#4bd6ff');
  grad.addColorStop(1, night ? '#e989ac' : sunset ? '#ffe781' : '#fff5b2');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, y + 1);
  if (night) {
    ctx.fillStyle = '#fff5b8';
    for (let i = 0; i < 65; i++) ctx.fillRect(random() * w, random() * y, 1.5, 1.5);
  }
  ctx.fillStyle = night ? '#fffbe5' : '#fff6b2';
  ctx.beginPath(); ctx.arc(w * (night ? .24 : .72), y * .5, Math.min(y * .14, 24), 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const x = ((i + random()) / 5) * w, v = (.2 + random() * .48) * y;
    polygon(ctx, night ? '#604e9b' : sunset ? '#ffd59a' : '#fffce0', x - 34, v, x - 16, v - 4,
      x - 9, v - 12, x + 4, v - 12, x + 11, v - 5, x + 24, v - 4, x + 37, v);
  }
  for (let i = 0; i < 10; i++) {
    const x = w * i / 9, u = y * (.34 + random() * .12);
    polygon(ctx, night ? '#574282' : sunset ? '#c35666' : '#6197c8', x - 70, y, x, y - u, x + 64, y);
    polygon(ctx, night ? '#473578' : sunset ? '#934568' : '#4874b2', x, y - u, x + 64, y, x + 20, y);
    if (id === 'vespa') polygon(ctx, '#fafdea', x - 15, y - u * .78, x, y - u, x + 14, y - u * .78, x + 2, y - u * .84);
  }
  if (id !== 'vespa') {
    for (const [x, width, height] of [[.2, .48, .46], [.96, .42, .51], [.03, .36, .61], [.82, .3, .32]]) {
      mesa(ctx, x * w, y, width * w, y * height, night);
    }
  }
}

function interior(ctx, w, h, floorY, cave) {
  const dark = cave ? '#29254b' : '#562a40';
  ctx.fillStyle = dark; ctx.fillRect(0, 0, w, floorY);
  for (let x = 0; x < w; x += 26) {
    if (cave) {
      polygon(ctx, '#474171', x, 0, x + 28, 0, x + 21, floorY * .7, x - 12, floorY);
      polygon(ctx, '#59518a', x, 0, x + 28, 0, x + 21, floorY * .7);
    } else {
      ctx.fillStyle = x % 52 ? '#9e4939' : '#b9533b'; ctx.fillRect(x, 0, 24, floorY);
    }
  }
  for (const k of [.07, .5, .93]) {
    const x = k * w;
    ctx.fillStyle = '#42203a'; ctx.fillRect(x - 10, 0, 20, floorY);
    ctx.fillStyle = '#bc6f39'; ctx.fillRect(x - 7, 0, 9, floorY);
    polygon(ctx, '#704035', x - 8, floorY * .42, x - 70, 0, x - 52, 0, x - 8, floorY * .29);
  }
  if (!cave) {
    for (const k of [.28, .72]) {
      const x = w * k, y = floorY * .5;
      ctx.fillStyle = '#421e38'; ctx.fillRect(x - 31, y, 62, 60);
      for (const dx of [-25, 2]) for (const dy of [5, 31]) {
        ctx.fillStyle = dy === 5 ? '#363984' : '#8058b0'; ctx.fillRect(x + dx, y + dy, 23, 23);
      }
    }
  }
  for (let k = -14; k < 14; k++) {
    const x = w / 2 + k * 18, v = w / 2 + k * 54;
    polygon(ctx, cave ? k % 2 ? '#564c77' : '#5c527d' : k % 2 ? '#b97250' : '#994e42',
      x, floorY, x + 19, floorY, v + 55, h, v, h);
  }
  if (cave) {
    for (const x of [w * .15, w * .8]) {
      polygon(ctx, '#8656e1', x, floorY, x - 6, floorY - 29, x + 3, floorY - 47, x + 9, floorY - 29, x + 5, floorY);
      polygon(ctx, '#d6a7ff', x, floorY, x - 6, floorY - 29, x + 3, floorY - 47);
    }
  }
}

export function scenery(id, width, height) {
  const c = document.createElement('canvas');
  const w = c.width = id === 'vespa' ? 380 : 320;
  const h = c.height = Math.max(1, Math.round(height * w / width));
  const ctx = c.getContext('2d'), y = Math.round(HORIZON[id] * h), random = rng(43 + id.charCodeAt(0));
  if (id === 'holly' || id === 'whack') {
    interior(ctx, w, h, y, id === 'whack');
    return c;
  }
  skyline(ctx, w, y, id, random);
  const grass = ['keetch', 'spank', 'derby', 'chili', 'vespa'].includes(id);
  ctx.fillStyle = grass ? '#8bc34c' : id === 'smoke' ? '#47365f' : '#e99c53'; ctx.fillRect(0, y, w, h - y);
  for (let k = 0; k < 14; k++) {
    const x = w * random(), v = y + (h - y) * random();
    polygon(ctx, grass ? '#80b746' : id === 'smoke' ? '#4e4068' : '#df8f4b', x - 78, v, x, v - 10, x + 94, v + 6);
  }
  for (let i = 0; i < 230; i++) {
    const x = random() * w, z = random(), v = y + (h - y) * z;
    ctx.fillStyle = random() < .5 ? '#ffffff2d' : '#48163416'; ctx.fillRect(x, v, 2 + z * 7, 1 + z);
  }
  if (id === 'quickdraw') {
    polygon(ctx, '#f6bf73', 145, y, 175, y, w * 1.8, h, -w * .8, h);
    for (const side of [0, 1]) for (let i = 1; i <= 3; i++) {
      const d = 23 * i * i;
      cabin(ctx, w / 2 + (side ? 1 : -1) * (25 + d), y + d * .46, d * .012, i === 1, !side);
    }
  }
  if (['bottles', 'jar', 'chili', 'spank', 'lasso'].includes(id)) {
    cabin(ctx, id === 'jar' ? w * .8 : w * .22, y + 2, Math.min(1, y / 90), true, false);
    if (id !== 'bottles') fence(ctx, w, y + 7, .76);
    if (id === 'lasso') fence(ctx, w, h * .83, 1.35);
  }
  if (id === 'keetch' || id === 'cowmilk') {
    grandstand(ctx, w, y, random);
    if (id === 'keetch') {
      ctx.fillStyle = '#fff7b3';
      for (const lane of [.505, .615, .725, .835]) for (let x = 0; x < w; x += 18) ctx.fillRect(x, h * lane, 12, 2);
    } else fence(ctx, w, y + 16, 1);
  }
  return c;
}

// Runners keep their original course units. At z=0 the perspective projection
// returns the exact on-screen player position used by their collision and FX code.
export function trackCamera(width, horizon, playerY) {
  const focal = playerY - horizon;
  const scale = (z) => focal / (focal + z);
  const x = (lane, scale) => width / 2 + (lane - width / 2) * scale;
  const y = (scale) => horizon + focal * scale;
  function strip(ctx, color, left, right, far, near) {
    polygon(ctx, color, x(left, far), y(far), x(right, far), y(far),
      x(right, near), y(near), x(left, near), y(near));
  }
  return { scale, x, y, strip };
}
