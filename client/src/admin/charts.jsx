// Tiny inline SVG charts for the back office. No chart library: bars, stacked bars, horizontal bars.
import React from 'react';

export const SRC_COLORS = {
  start: '#8a7a84', poker: '#ff3d8b', blackjack: '#2ee6d6', mines: '#8dff5a', pvp: '#ffa14a', fawn: '#c99bff', golf: '#5ab0ff',
  slots: '#f2c65a', scum: '#b5d68a', store: '#ff6f7d', invest: '#9ad0c2', barn: '#d98c5f', risk: '#e3e3e3', admin: '#ffffff', other: '#666',
};

/** Vertical bars. data: [{ label, value, title? }] */
export function Bars({ data, height = 120, color = 'var(--teal)', fmt = (v) => v, every = 1, ariaLabel = 'chart' }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / Math.max(1, data.length);
  return (
    <figure className="bo-bars" style={{ height }} aria-label={ariaLabel}>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img">
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 4);
          return <rect key={i} x={i * w + w * 0.12} y={height - 1 - h} width={w * 0.76} height={Math.max(h, d.value ? 1 : 0)} fill={d.color || color} rx="0.6"><title>{d.title || `${d.label}: ${fmt(d.value)}`}</title></rect>;
        })}
      </svg>
      <div className="bo-bars-x">{data.map((d, i) => <span key={i} style={{ width: `${w}%` }}>{i % every === 0 ? d.label : ''}</span>)}</div>
      <span className="bo-bars-max num">{fmt(max)}</span>
    </figure>
  );
}

/** Daily money by source: gains stack up from the middle line, losses stack down. */
export function Diverging({ days, sources, height = 170, fmt }) {
  let top = 1, bot = 1;
  for (const d of days) { let p = 0, n = 0; for (const s of sources) { const v = d[s] || 0; if (v > 0) p += v; else n -= v; } top = Math.max(top, p); bot = Math.max(bot, n); }
  const scale = (height - 6) / (top + bot), zero = 3 + top * scale, w = 100 / Math.max(1, days.length);
  return (
    <figure className="bo-bars" style={{ height }} aria-label="Daily money by source">
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img">
        <line x1="0" x2="100" y1={zero} y2={zero} stroke="rgba(251,244,234,.3)" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
        {days.map((d, i) => {
          let up = zero, down = zero;
          return sources.map((s) => {
            const v = d[s] || 0; if (!v) return null;
            const h = Math.abs(v) * scale; let y;
            if (v > 0) { up -= h; y = up; } else { y = down; down += h; }
            return <rect key={`${i}${s}`} x={i * w + w * 0.14} y={y} width={w * 0.72} height={h} fill={SRC_COLORS[s] || '#888'}><title>{`${d.day} · ${s}: ${fmt(v)}`}</title></rect>;
          });
        })}
      </svg>
      <div className="bo-bars-x">{days.map((d, i) => <span key={i} style={{ width: `${w}%` }}>{i % 5 === 0 ? d.day.slice(5) : ''}</span>)}</div>
      <span className="bo-bars-max num">+{fmt(top)}</span><span className="bo-bars-min num">−{fmt(bot)}</span>
    </figure>
  );
}

/** Horizontal bars that can go negative (net flows). rows: [{ key, label, value, color, sub? }] */
export function HBars({ rows, fmt, onPick }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  const anyNeg = rows.some((r) => r.value < 0);
  return (
    <ul className="bo-hbars">
      {rows.map((r) => {
        const pct = (Math.abs(r.value) / max) * (anyNeg ? 50 : 100);
        return (
          <li key={r.key} onClick={onPick ? () => onPick(r) : undefined} className={onPick ? 'pick' : ''}>
            <span className="ell">{r.label}{r.sub ? <small className="muted"> {r.sub}</small> : null}</span>
            <span className="bo-hbar-track">
              <i style={{ left: anyNeg ? (r.value < 0 ? `${50 - pct}%` : '50%') : 0, width: `${pct}%`, background: r.color || (r.value < 0 ? 'var(--neg)' : 'var(--pos)') }} />
              {anyNeg && <b className="bo-hbar-zero" />}
            </span>
            <span className={`num r ${r.value < 0 ? 'neg' : ''}`}>{fmt(r.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Lines over days. series: [{ key, label, color, values: number[] }], labels: string[] */
export function Lines({ series, labels, height = 140, every = 5, fmt = (v) => v }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const n = Math.max(1, labels.length), w = 100 / n;
  const pt = (v, i) => (i * w + w / 2).toFixed(2) + ',' + (height - 2 - (v / max) * (height - 6)).toFixed(2);
  return (
    <figure className="bo-bars" style={{ height }} aria-label={series.map((s) => s.label).join(', ')}>
      <svg viewBox={'0 0 100 ' + height} preserveAspectRatio="none" role="img">
        {series.map((s) => <polyline key={s.key} points={s.values.map(pt).join(' ')} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"><title>{s.label}</title></polyline>)}
        {labels.map((l, i) => <rect key={i} x={i * w} y="0" width={w} height={height} fill="transparent"><title>{l + ': ' + series.map((s) => s.label + ' ' + fmt(s.values[i])).join(' · ')}</title></rect>)}
      </svg>
      <div className="bo-bars-x">{labels.map((l, i) => <span key={i} style={{ width: w + '%' }}>{i % every === 0 ? l : ''}</span>)}</div>
      <span className="bo-bars-max num">{fmt(max)}</span>
    </figure>
  );
}

/** Stacked bars. rows: [{ label, title?, parts: { key: value } }], keys in stack order, colors by key. */
export function Stacked({ rows, keys, colors, height = 140, every = 5, fmt = (v) => v, names = {} }) {
  const max = Math.max(1, ...rows.map((r) => keys.reduce((a, k) => a + (r.parts[k] || 0), 0)));
  const w = 100 / Math.max(1, rows.length);
  return (
    <figure className="bo-bars" style={{ height }} aria-label="stacked chart">
      <svg viewBox={'0 0 100 ' + height} preserveAspectRatio="none" role="img">
        {rows.map((r, i) => {
          let y = height - 1;
          return keys.map((k) => {
            const v = r.parts[k] || 0; if (!v) return null;
            const h = (v / max) * (height - 4); y -= h;
            return <rect key={i + k} x={i * w + w * 0.12} y={y} width={w * 0.76} height={h} fill={colors[k] || '#888'}><title>{(r.title || r.label) + ' · ' + (names[k] || k) + ': ' + fmt(v)}</title></rect>;
          });
        })}
      </svg>
      <div className="bo-bars-x">{rows.map((r, i) => <span key={i} style={{ width: w + '%' }}>{i % every === 0 ? r.label : ''}</span>)}</div>
      <span className="bo-bars-max num">{fmt(max)}</span>
    </figure>
  );
}

/** Hour-of-day by day-of-week. grid: 7 rows (Sun..Sat) of 24 numbers. */
export function Heatmap({ grid, rows, fmt = (v) => v, color = '46, 230, 214' }) {
  const max = Math.max(1, ...grid.flat());
  const hl = (h) => (h === 0 ? '12a' : h < 12 ? h + 'a' : h === 12 ? '12p' : (h - 12) + 'p');
  return (
    <div className="bo-heat" role="img" aria-label="Activity by hour and weekday">
      <span />
      {Array.from({ length: 24 }, (_, h) => <span key={h} className="bo-heat-h">{h % 3 === 0 ? hl(h) : ''}</span>)}
      {grid.map((row, d) => [
        <span key={'l' + d} className="bo-heat-d">{rows[d]}</span>,
        ...row.map((v, h) => <i key={d + '-' + h} style={{ background: v ? 'rgba(' + color + ', ' + (0.08 + 0.92 * (v / max)).toFixed(3) + ')' : 'rgba(251, 244, 234, .03)' }} title={rows[d] + ' ' + hl(h) + ': ' + fmt(v)} />),
      ])}
    </div>
  );
}

/** A tiny bar strip for small multiples. */
export function Spark({ values, color = 'var(--teal)', height = 28 }) {
  const max = Math.max(1, ...values), w = 100 / Math.max(1, values.length);
  return (
    <svg className="bo-spark" viewBox={'0 0 100 ' + height} preserveAspectRatio="none" style={{ height }} role="img" aria-hidden="true">
      {values.map((v, i) => <rect key={i} x={i * w + w * 0.1} y={height - (v / max) * height} width={w * 0.8} height={(v / max) * height} fill={color} />)}
    </svg>
  );
}
