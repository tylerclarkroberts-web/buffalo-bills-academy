// Keyboard alternatives use the same actions and hit tests as a tap.
const aim = 'Arrow keys to aim · Space';
const leftRight = '← →';
export function keyHint(id, role) {
  return {
    quickdraw: 'Space', chili: 'Space', tumble: 'Hold Space', lasso: aim, bottles: aim,
    smoke: '1–4 in reading order', whack: '1–9 in reading order',
    derby: leftRight, minecart: leftRight, vespa: leftRight, jar: leftRight,
    cowmilk: 'Hold Space · ← →', holly: 'Space · 1–3',
    spank: role === 'kid' ? 'Arrow keys' : 'Arrow keys · Space',
    keetch: role === 'connor' ? aim : '↑ ↓ dodge · → tackle · Space punch',
  }[id];
}

export function keyboard(id, role, game, w, h) {
  const usingCursor = id === 'lasso' || id === 'bottles' || (id === 'keetch' && role === 'connor');
  const held = new Set();
  let visible = false, x = w / 2, y = h / 2;
  const key = (k, down) => {
    if (down) held.add(k); else held.delete(k);
    if (usingCursor) {
      if (k.startsWith('Arrow') || k === ' ') visible = true;
      if (down && k === ' ') { game.down(x, y); game.up?.(x, y); }
    } else if (id === 'quickdraw' || id === 'chili') {
      if (down && k === ' ') game.down();
    } else game.key?.(k, down);
  };
  return {
    key,
    reset() { for (const k of held) key(k, false); visible = false; },
    update(dt) {
      if (!visible) return;
      const vx = +held.has('ArrowRight') - held.has('ArrowLeft');
      const vy = +held.has('ArrowDown') - held.has('ArrowUp');
      const step = Math.max(w, h) * dt / Math.max(1, Math.hypot(vx, vy));
      x = Math.min(w, Math.max(0, x + vx * step));
      y = Math.min(h, Math.max(0, y + vy * step));
    },
    draw(ctx) {
      if (!visible) return;
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(x + 7 * a, y + 7 * b); ctx.lineTo(x + 18 * a, y + 18 * b);
      }
      ctx.lineWidth = 5; ctx.strokeStyle = '#1d1745'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffe975'; ctx.stroke(); ctx.restore();
    },
  };
}
