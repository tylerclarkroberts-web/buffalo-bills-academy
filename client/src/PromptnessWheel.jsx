import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from './api.js';
import { money } from './util.js';
import './promptness-wheel.css';
import { PromptnessProgress } from './PromptnessProgress.jsx';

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

/** One crisp status line for the wheel modal (display only; server status text is unchanged). */
function wheelStatusLine(pr) {
  if (!pr) return '';
  const games = pr.activePokerGames ?? 0;
  if (pr.missedToday ?? pr.wantedToday) return 'Missed a poker turn today · streak resets at midnight MT';
  if (pr.qualifyingToday) {
    const next = pr.nextReward;
    const reward = next?.kind === 'wheel' ? 'a Wheel spin' : money(next?.amount || 10);
    return `On track for ${reward} at midnight MT · ${games}/6 games · No missed poker turns`;
  }
  return `${games}/6 games so far · 6+ games and no missed poker turns keeps the streak`;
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

  return (
    <div className="pw-backdrop" role="dialog" aria-modal="true" aria-label="Promptness Wheel" onClick={(e) => { if (e.target === e.currentTarget && !spinning) onClose?.(); }}>
      <div className="pw-modal" data-test="promptness-wheel-modal">
        <div className="pw-head">
          <div className="pw-title">
            <h2 className="western">Promptness Wheel</h2>
            <span className="pw-sub">{view === 'odds' ? 'Odds & wheel-only snails' : 'Day 5+ reward · avg ~$130'}</span>
          </div>
          <div className="pw-head-actions">
            <button type="button" className="pw-icon-btn pw-odds-btn" onClick={() => setView(view === 'wheel' ? 'odds' : 'wheel')} aria-pressed={view === 'odds'}>
              {view === 'wheel' ? 'Odds' : '← Wheel'}
            </button>
            <button type="button" className="pw-icon-btn pw-sound-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} title={muted ? 'Sound off' : 'Sound on'}>
              {muted ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
              )}
            </button>
            <button type="button" className="pw-icon-btn pw-close-btn" disabled={spinning} onClick={onClose} aria-label="Close">×</button>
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
                <li className="jackpot"><span>$10,000 Jackpot</span><b className="num">0.001%</b></li>
              </ul>
            </div>
            <div className="pw-card">
              <p className="pw-kicker">Special Prizes (8.000%)</p>
              <ul className="pw-odds-list">
                <li><span>Tobacco (Cheroot → Briar Pipe)</span><b className="num">3.00%</b></li>
                <li><span>Mid-Tier Store Items</span><b className="num">3.00%</b></li>
                <li className="snail"><span>Wheel-Exclusive Rare Snails ★</span><b className="num">2.00%</b></li>
              </ul>
              <p className="pw-kicker" style={{ marginTop: 10 }}>4 Wheel-Only Snails</p>
              <div className="pw-snail-row">
                <span className="pw-snail-chip">Scaly-Foot</span>
                <span className="pw-snail-chip">Painted Tree</span>
                <span className="pw-snail-chip">Geography Cone</span>
                <span className="pw-snail-chip">Violet Bubble-Raft</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="pw-body">
            <div className="pw-wheel-col">
              <div className="pw-stage">
                <svg className={`pw-pointer ${ticking ? 'tick' : ''}`} viewBox="0 0 28 34" aria-hidden="true">
                  <defs>
                    <linearGradient id="pw-ptr-metal" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#fff3c4" />
                      <stop offset="0.45" stopColor="#f0c860" />
                      <stop offset="1" stopColor="#a8741f" />
                    </linearGradient>
                  </defs>
                  <path d="M14 33 L3 7 A11 11 0 0 1 25 7 Z" fill="url(#pw-ptr-metal)" stroke="#3a230b" strokeWidth="2" />
                  <path d="M14 28 L7.5 9" stroke="#fff6d8" strokeWidth="1" opacity="0.7" strokeLinecap="round" />
                  <circle cx="14" cy="9" r="3.4" fill="#3a230b" />
                </svg>
                <svg className="pw-svg" viewBox="0 0 240 240" aria-hidden="true">
                  <defs>
                    <linearGradient id="pw-rim-metal" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#f6df9a" />
                      <stop offset="0.28" stopColor="#b8862f" />
                      <stop offset="0.5" stopColor="#f3d98c" />
                      <stop offset="0.74" stopColor="#8d6220" />
                      <stop offset="1" stopColor="#e8c56e" />
                    </linearGradient>
                    <radialGradient id="pw-hub-metal" cx="0.38" cy="0.32" r="0.75">
                      <stop offset="0" stopColor="#4a3220" />
                      <stop offset="0.7" stopColor="#23160d" />
                      <stop offset="1" stopColor="#120b06" />
                    </radialGradient>
                    <radialGradient id="pw-hub-dot" cx="0.35" cy="0.3" r="0.8">
                      <stop offset="0" stopColor="#fff1c2" />
                      <stop offset="0.55" stopColor="#e4b75a" />
                      <stop offset="1" stopColor="#9a6a1e" />
                    </radialGradient>
                    <radialGradient id="pw-bulb-gold" cx="0.35" cy="0.3" r="0.8">
                      <stop offset="0" stopColor="#fff8dc" />
                      <stop offset="0.45" stopColor="#ffd978" />
                      <stop offset="1" stopColor="#c98a22" />
                    </radialGradient>
                    <radialGradient id="pw-bulb-ivory" cx="0.35" cy="0.3" r="0.8">
                      <stop offset="0" stopColor="#ffffff" />
                      <stop offset="0.5" stopColor="#fff3d6" />
                      <stop offset="1" stopColor="#d9c39a" />
                    </radialGradient>
                  </defs>
                  <circle cx="120" cy="120" r="118" fill="url(#pw-rim-metal)" />
                  <circle cx="120" cy="120" r="113.2" fill="none" stroke="#5a3a12" strokeWidth="0.8" opacity="0.7" />
                  <circle cx="120" cy="120" r="110.5" fill="#2a1a0e" />
                  {Array.from({ length: 24 }, (_, i) => {
                    const [bx, by] = polar(120, 120, 114.4, i * 15);
                    const gold = i % 2 === 0;
                    return (
                      <g key={`bulb-${i}`} className={`pw-bulb ${gold ? 'gold' : 'ivory'}`} style={{ animationDelay: `${(i % 2) * 0.9}s` }}>
                        <circle cx={bx} cy={by} r="4.6" fill={gold ? '#ffcf5a' : '#fff1cc'} opacity="0.22" />
                        <circle cx={bx} cy={by} r="2.5" fill={gold ? 'url(#pw-bulb-gold)' : 'url(#pw-bulb-ivory)'} stroke="#4a2e0c" strokeWidth="0.5" />
                      </g>
                    );
                  })}
                  <g transform={`rotate(${angle.toFixed(2)} 120 120)`}>
                    {SLICES.map((s, i) => {
                      const a0 = i * SLICE_DEG;
                      const a1 = a0 + SLICE_DEG;
                      const mid = a0 + SLICE_DEG / 2;
                      const [tx, ty] = polar(120, 120, 74, mid);
                      const [px, py] = polar(120, 120, 110, a0);
                      return (
                        <g key={i}>
                          <path d={wedgePath(120, 120, 108, a0, a1)} fill={s.fill} stroke={s.key === 'jackpot' ? '#ffe08a' : s.key === 'snail' ? '#f0d27a' : '#d4a34a'} strokeWidth={s.key === 'jackpot' || s.key === 'snail' ? 1.8 : 1.1} />
                          {(s.key === 'jackpot' || s.key === 'snail') && (
                            <path d={wedgePath(120, 120, 104, a0 + 1.2, a1 - 1.2)} fill="none" stroke={s.key === 'jackpot' ? '#ffe9a3' : '#8ff7ec'} strokeWidth="0.7" opacity="0.75" />
                          )}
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
                  <circle cx="120" cy="120" r="23" fill="none" stroke="url(#pw-rim-metal)" strokeWidth="1.2" opacity="0.9" />
                  <circle cx="120" cy="120" r="21" fill="url(#pw-hub-metal)" stroke="#e4b75a" strokeWidth="2.6" />
                  <circle cx="120" cy="120" r="8" fill="url(#pw-hub-dot)" stroke="#7a5216" strokeWidth="0.6" />
                </svg>
              </div>
              <div className="pw-prize-strip" aria-label="Prize highlights">
                <span className="pw-prize-pill jackpot"><b>$10,000</b> Jackpot</span>
                <span className="pw-prize-dot" aria-hidden="true">·</span>
                <span className="pw-prize-pill smoke">Smoke Shop</span>
                <span className="pw-prize-dot" aria-hidden="true">·</span>
                <span className="pw-prize-pill snail">★ 4 Exclusive Snails</span>
              </div>
              <button
                type="button"
                className={`pw-spin-btn ${spins > 0 ? 'ready' : 'locked'}`}
                data-test="promptness-spin-btn"
                disabled={spinning || spins < 1}
                onClick={doSpin}
              >
                {spinning ? 'Spinning…' : spins > 0 ? `Spin the Wheel${spins > 1 ? ` · ${spins} left` : ''}` : 'Unlocks on Day 5 · Avg $130/spin'}
              </button>
              {err && <p className="error small" style={{ margin: 0 }}>{err}</p>}
            </div>

            <div className="pw-info-col">
              {reveal && (
                <div className={`pw-card pw-reveal tier-${reveal.tier || 'common'}`} data-test="promptness-reveal">
                  <p className="pw-kicker">
                    {reveal.kind === 'snail' ? '★ Wheel-Exclusive Rare Snail' : reveal.tier === 'jackpot' ? '✦ $10,000 JACKPOT!' : reveal.kind === 'tobacco' ? 'Smoke Shop Prize' : reveal.kind === 'item' ? 'General Store Prize' : 'Cash Bonus Won'}
                  </p>
                  <h3 className="pw-prize-big num">{reveal.convertedToCash ? `${money(reveal.convertedToCash)} Cash` : reveal.label}</h3>
                  <p className="pw-detail">{reveal.detail}</p>
                </div>
              )}

              <PromptnessProgress pr={pr} compact className="pp-in-wheel" todayText={wheelStatusLine(pr)} />
              <p className="pw-rule">6+ active poker games · no missed poker turns</p>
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
