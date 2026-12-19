import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from './api.js';
import { money } from './util.js';
import './promptness-wheel.css';

// 12 contrasting vintage-saloon slices. Each server prize's `slice` maps onto one of these.
const SLICES = [
  { key: 'jackpot',   label: '$10,000',   sub: 'JACKPOT',  fill: '#b5242e', text: '#ffe57f' },
  { key: 'cash-69',   label: '$69',       sub: 'CASH',     fill: '#efe1c2', text: '#24180d' },
  { key: 'cash-low',  label: '$77–$96',   sub: 'CASH',     fill: '#2c3d32', text: '#f3e7ce' },
  { key: 'tobacco',   label: 'TOBACCO',   sub: 'STASH',    fill: '#6f4222', text: '#fae4b6' },
  { key: 'cash-mid',  label: '$105–$142', sub: 'CASH',     fill: '#1f3548', text: '#f3e7ce' },
  { key: 'cash-169',  label: '$169',      sub: 'CASH',     fill: '#b98527', text: '#1a1107' },
  { key: 'snail',     label: 'SNAIL ★',   sub: 'RARE BUG', fill: '#4f2c7e', text: '#7ff5ea' },
  { key: 'cash-high', label: '$200–$320', sub: 'CASH',     fill: '#254437', text: '#f6ebd2' },
  { key: 'item',      label: 'STORE',     sub: 'MID-TIER', fill: '#8a3c22', text: '#fbe8c4' },
  { key: 'cash-big',  label: '$420–$750', sub: 'CASH',     fill: '#1f4d4a', text: '#ffeaa7' },
  { key: 'cash-mega', label: '$1K–$2.5K', sub: 'BIG HIT',  fill: '#5c2345', text: '#ffe08a' },
  { key: 'cash-69',   label: '$69',       sub: 'CASH',     fill: '#e7d5af', text: '#24180d' },
];

const SLICE_DEG = 360 / SLICES.length;
const SPIN_MS = 4600;

function polar(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function wedgePath(cx, cy, r, startDeg, endDeg) {
  const [x1, y1] = polar(cx, cy, r, startDeg);
  const [x2, y2] = polar(cx, cy, r, endDeg);
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

function playTick(ctxRef, muted) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.032);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.038);
  } catch { /* audio optional */ }
}

function playWinChime(ctxRef, muted, tier) {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const notes = tier === 'jackpot' || tier === 'rare-snail'
      ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  } catch { /* audio optional */ }
}

function pickSliceIndex(sliceKey) {
  const matches = [];
  SLICES.forEach((s, i) => { if (s.key === sliceKey) matches.push(i); });
  if (!matches.length) return 1;
  return matches[Math.floor(Math.random() * matches.length)];
}

export function PromptnessWheelModal({ initialStatus, onClose, onStatusChange }) {
  const [status, setStatus] = useState(initialStatus || null);
  const [view, setView] = useState('wheel'); // 'wheel' | 'odds'
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [ticking, setTicking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [reveal, setReveal] = useState(null);
  const [err, setErr] = useState('');
  const audioRef = useRef(null);
  const rafRef = useRef(0);
  const angleRef = useRef(0);

  useEffect(() => {
    let alive = true;
    api('GET', '/promptness').then((st) => {
      if (alive) { setStatus(st); onStatusChange?.(st); }
    }).catch(() => {});
    const onKey = (e) => { if (e.key === 'Escape' && !spinning) onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spinning]);

  const doSpin = async () => {
    if (spinning || !status?.unclaimedSpins) return;
    setErr('');
    setReveal(null);
    setSpinning(true);
    try {
      const res = await api('POST', '/promptness/spin');
      const idx = pickSliceIndex(res.prize?.slice);
      const centerDeg = idx * SLICE_DEG + SLICE_DEG / 2;
      const jitter = (Math.random() - 0.5) * (SLICE_DEG * 0.45);
      const targetMod = (360 - ((centerDeg + jitter) % 360) + 360) % 360;
      const start = angleRef.current;
      const curMod = ((start % 360) + 360) % 360;
      const deltaMod = (targetMod - curMod + 360) % 360;
      const extraTurns = 6 * 360;
      const totalDelta = extraTurns + deltaMod;
      const t0 = performance.now();
      let lastPeg = Math.floor(start / SLICE_DEG);

      const step = (now) => {
        const p = Math.min(1, (now - t0) / SPIN_MS);
        const eased = 1 - Math.pow(1 - p, 4.2);
        const nextAngle = start + totalDelta * eased;
        angleRef.current = nextAngle;
        setAngle(nextAngle);
        const peg = Math.floor(nextAngle / SLICE_DEG);
        if (peg !== lastPeg) {
          lastPeg = peg;
          setTicking(true);
          playTick(audioRef, muted);
          setTimeout(() => setTicking(false), 65);
        }
        if (p < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          setSpinning(false);
          setReveal(res.prize);
          if (res.status) {
            setStatus(res.status);
            onStatusChange?.(res.status);
          }
          playWinChime(audioRef, muted, res.prize?.tier);
          refreshSession().catch(() => {});
        }
      };
      rafRef.current = requestAnimationFrame(step);
    } catch (e) {
      setSpinning(false);
      setErr(e?.message || 'Could not spin right now.');
    }
  };

  const pr = status;
  const spins = pr?.unclaimedSpins || 0;
  const steps = [
    ['Day 1', '$10', 1],
    ['Day 2', '$20', 2],
    ['Day 3', '$40', 3],
    ['Day 4', '$69', 4],
    ['Day 5+', 'WHEEL', 5],
  ];

  return (
    <div className="pw-backdrop" role="dialog" aria-modal="true" aria-label="Promptness Wheel" onClick={(e) => { if (e.target === e.currentTarget && !spinning) onClose?.(); }}>
      <div className="pw-modal" data-test="promptness-wheel-modal">
        <div className="pw-head">
          <div className="pw-title">
            <h2 className="western">Promptness Wheel</h2>
            <span className="pw-sub">Day 5+ streak reward · avg ~$130</span>
          </div>
          <div className="pw-head-actions">
            <button type="button" className="pw-icon-btn" onClick={() => setView(view === 'wheel' ? 'odds' : 'wheel')}>
              {view === 'wheel' ? 'Odds & Snails' : '← Wheel'}
            </button>
            <button type="button" className="pw-icon-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? 'Muted' : 'Sound'}
            </button>
            <button type="button" className="pw-icon-btn" disabled={spinning} onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>

        {view === 'odds' ? (
          <div className="pw-odds-grid">
            <div className="pw-card">
              <p className="pw-kicker">Cash Prizes (92.000%)</p>
              <ul className="pw-odds-list">
                <li><span>$69 – $96</span><b className="num">62.50%</b></li>
                <li><span>$105 – $169</span><b className="num">21.40%</b></li>
                <li><span>$200 – $320</span><b className="num">6.30%</b></li>
                <li><span>$420 – $750</span><b className="num">1.55%</b></li>
                <li><span>$1,000 – $2,500</span><b className="num">0.249%</b></li>
                <li><span>$10,000 Jackpot</span><b className="num">0.001%</b></li>
              </ul>
            </div>
            <div className="pw-card">
              <p className="pw-kicker">Special Prizes (8.000%)</p>
              <ul className="pw-odds-list">
                <li><span>Tobacco (Cheroot → Briar Pipe)</span><b className="num">3.00%</b></li>
                <li><span>Mid-Tier Store Items</span><b className="num">3.00%</b></li>
                <li><span>Wheel-Exclusive Rare Snails ★</span><b className="num">2.00%</b></li>
              </ul>
              <p className="pw-kicker" style={{ marginTop: 10 }}>4 Wheel-Only Snails</p>
              <p className="pw-detail">Scaly-Foot Snail · Painted Tree Snail · Geography Cone Snail · Violet Bubble-Raft Snail</p>
            </div>
          </div>
        ) : (
          <div className="pw-body">
            <div className="pw-wheel-col">
              <div className="pw-stage">
                <svg className={`pw-pointer ${ticking ? 'tick' : ''}`} viewBox="0 0 28 34" aria-hidden="true">
                  <path d="M14 33 L3 7 A11 11 0 0 1 25 7 Z" fill="#f2c96b" stroke="#3a230b" strokeWidth="2.2" />
                  <circle cx="14" cy="9" r="3.4" fill="#3a230b" />
                </svg>
                <svg className="pw-svg" viewBox="0 0 240 240" aria-hidden="true">
                  <circle cx="120" cy="120" r="117" fill="#3b2514" stroke="#d4a34a" strokeWidth="3.5" />
                  <g transform={`rotate(${angle.toFixed(2)} 120 120)`}>
                    {SLICES.map((s, i) => {
                      const a0 = i * SLICE_DEG;
                      const a1 = a0 + SLICE_DEG;
                      const mid = a0 + SLICE_DEG / 2;
                      const [tx, ty] = polar(120, 120, 74, mid);
                      const [px, py] = polar(120, 120, 110, a0);
                      return (
                        <g key={i}>
                          <path d={wedgePath(120, 120, 108, a0, a1)} fill={s.fill} stroke="#d4a34a" strokeWidth="1.2" />
                          <text
                            x={tx}
                            y={ty}
                            fill={s.text}
                            fontSize="8.8"
                            fontWeight="800"
                            textAnchor="middle"
                            dominantBaseline="central"
                            transform={`rotate(${mid - 90} ${tx.toFixed(1)} ${ty.toFixed(1)})`}
                          >
                            {s.label}
                          </text>
                          <circle cx={px} cy={py} r="2.7" fill="#f8d884" stroke="#42270c" strokeWidth="0.8" />
                        </g>
                      );
                    })}
                  </g>
                  <circle cx="120" cy="120" r="21" fill="#23160d" stroke="#e4b75a" strokeWidth="3" />
                  <circle cx="120" cy="120" r="8" fill="#e4b75a" />
                </svg>
              </div>
              <button
                type="button"
                className="pw-spin-btn"
                data-test="promptness-spin-btn"
                disabled={spinning || spins < 1}
                onClick={doSpin}
              >
                {spinning ? 'Spinning…' : spins > 0 ? `Spin the Wheel (${spins} left)` : 'Earn a Spin on Day 5+'}
              </button>
              {err && <p className="error small" style={{ margin: 0 }}>{err}</p>}
            </div>

            <div className="pw-info-col">
              {reveal ? (
                <div className={`pw-card pw-reveal tier-${reveal.tier || 'common'}`} data-test="promptness-reveal">
                  <p className="pw-kicker">
                    {reveal.kind === 'snail' ? '★ Wheel-Exclusive Rare Snail' : reveal.tier === 'jackpot' ? '✦ $10,000 JACKPOT!' : reveal.kind === 'tobacco' ? 'Smoke Shop Prize' : reveal.kind === 'item' ? 'General Store Prize' : 'Cash Bonus Won'}
                  </p>
                  <h3 className="pw-prize-big num">{reveal.convertedToCash ? `${money(reveal.convertedToCash)} Cash` : reveal.label}</h3>
                  <p className="pw-detail">{reveal.detail}</p>
                </div>
              ) : (
                <div className="pw-card">
                  <p className="pw-kicker">Tonight’s Status</p>
                  <p className="pw-detail">
                    {pr?.wantedToday
                      ? 'Wanted poster today — streak resets at midnight MT.'
                      : pr?.qualifyingToday
                        ? pr.nextReward?.kind === 'wheel'
                          ? `On track for a Promptness Wheel spin at midnight MT (${pr.activePokerGames} poker games).`
                          : `On track for ${money(pr.nextReward?.amount || 10)} at midnight MT (${pr.activePokerGames} poker games).`
                        : `Be in >5 active poker games (${pr?.activePokerGames ?? 0}/6 now) with no wanted poster to keep your streak alive.`}
                  </p>
                </div>
              )}

              <div className="pw-card">
                <p className="pw-kicker">Streak Ladder · Current: {pr?.streak ?? 0}d</p>
                <div className="pw-ladder">
                  {steps.map(([d, v, n]) => {
                    const done = (pr?.streak || 0) >= n;
                    const next = !pr?.wantedToday && ((pr?.streak || 0) + 1 === n || ((pr?.streak || 0) >= 5 && n === 5));
                    return (
                      <div key={d} className={`pw-step ${done ? 'done' : ''} ${next ? 'next' : ''}`}>
                        <span>{d}</span>
                        <b className="num">{v}</b>
                      </div>
                    );
                  })}
                </div>
              </div>

              {!!pr?.recentSpins?.length && (
                <div className="pw-card">
                  <p className="pw-kicker">Recent Spins</p>
                  <div className="pw-history">
                    {pr.recentSpins.slice(0, 5).map((s, i) => (
                      <span key={i} className="pw-chip">{s.convertedToCash ? `${money(s.convertedToCash)}` : s.label}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
