import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { equityColor } from '../../../server/engine/equity.js';

const overlaps = (a, b, pad = 0) => a.left < b.right + pad && b.left - pad < a.right && a.top < b.bottom + pad && b.top - pad < a.bottom;

/**
 * On short felts (phones with a banner, the folded Duo, small landscape windows) the bar above your cards can land
 * on the pot. When it does, slide it the shortest distance that clears the pot and everything else on the table.
 * When it does not overlap the pot, nothing changes.
 */
function placeClearOfPot(el) {
  el.style.transform = '';
  const felt = el.closest('.felt-box');
  const pot = felt?.querySelector('.pot');
  if (!felt || !pot || !pot.textContent.trim()) return;
  const me = el.getBoundingClientRect();
  if (!me.width || !overlaps(me, pot.getBoundingClientRect(), 2)) return;
  const f = felt.getBoundingClientRect();
  const blocks = [];
  const sel = '.pot, .board, .seat-plate, .seat-cards, .seat-top, .bet, .dealer-btn, .seat-tags, .stack-chips, .dl-plate, .say, .speech';
  felt.querySelectorAll(sel).forEach((b) => {
    if (b === el) return;
    const r = b.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) blocks.push(r);
  });
  document.querySelectorAll('.turnbar, .actionbar, .preactionbar, .bar, .legal').forEach((b) => {
    const r = b.getBoundingClientRect();
    if (r.width > 2 && r.height > 2) blocks.push(r);
  });
  const fits = (dx, dy) => {
    const c = { left: me.left + dx, right: me.right + dx, top: me.top + dy, bottom: me.bottom + dy };
    if (c.left < Math.max(2, f.left - 6) || c.right > Math.min(innerWidth - 2, f.right + 6)) return false;
    if (c.top < Math.max(2, f.top)) return false;
    if (c.bottom > f.bottom + 2) return false;
    return !blocks.some((b) => overlaps(c, b, 2));
  };
  let best = null;
  for (let dy = -220; dy <= 220; dy += 2) {
    for (let dx = -320; dx <= 320; dx += 2) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (best && d >= best.d) continue;
      if (fits(dx, dy)) best = { d, dx, dy };
    }
  }
  if (best && (best.dx || best.dy)) el.style.transform = `translateX(-50%) translate(${best.dx}px, ${best.dy}px)`;
}

/** Compact bar: fill and color follow the win %, with the made-hand name beside the number. */
export function EquityBar({ equity }) {
  const ref = useRef(null);
  const [pct, setPct] = useState(0);
  const [color, setColor] = useState(() => equityColor(0));
  useEffect(() => {
    if (!equity) return;
    const id = requestAnimationFrame(() => {
      setPct(equity.winPct);
      setColor(equity.color);
    });
    return () => cancelAnimationFrame(id);
  }, [equity?.winPct, equity?.color]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => placeClearOfPot(el);
    run();
    // bets and chips settle a frame after layout; re-check once they have
    const raf = requestAnimationFrame(run);
    const felt = el.closest('.felt-box');
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    if (ro && felt) ro.observe(felt);
    window.addEventListener('resize', run);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener('resize', run); };
  });
  if (!equity) return null;
  return (
    <div
      ref={ref}
      className="eq-bar"
      data-test="hand-equity"
      style={{ '--eq': pct, '--eq-color': color }}
      title={
        equity.exact
          ? (equity.ranged
            ? 'Exact equity using only your cards, the board, active players, and public betting actions'
            : 'Exact equity using only your cards, the board, and active players')
          : (equity.ranged
            ? `Equity from ${(equity.trials || 0).toLocaleString()} deals using only your cards, the board, active players, and public betting actions`
            : `Equity from ${(equity.trials || 0).toLocaleString()} deals using only your cards, the board, and active players`)
      }
    >
      <span className="eq-track" aria-hidden="true"><span className="eq-fill" /></span>
      <span className="eq-meta">
        <span className="eq-pct" data-test="hand-equity-pct">Win {equity.winPct}%</span>
        {equity.made ? <span className="eq-hand" data-test="hand-made">{equity.made}</span> : null}
      </span>
    </div>
  );
}
