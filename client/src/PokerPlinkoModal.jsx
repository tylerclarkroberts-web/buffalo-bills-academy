import React, { useEffect, useRef, useState } from 'react';
import { api, refreshSession } from './api.js';
import { money } from './util.js';
import './poker-plinko.css';

const ROWS = 8;
const CANVAS_W = 580;
const CANVAS_H = 310;
const TOP_Y = 30;
const BOTTOM_Y = 282;
const COL_STEP = 56; // horizontal distance between adjacent slots at the bottom

function pegPos(row, col) {
  // Row r has r + 3 pegs centered around CANVAS_W / 2
  const count = row + 3;
  const rowSpan = (count - 1) * COL_STEP;
  const x = (CANVAS_W - rowSpan) / 2 + col * COL_STEP;
  const y = TOP_Y + 26 + row * ((BOTTOM_Y - TOP_Y - 46) / ROWS);
  return { x, y };
}

function slotX(slotIndex) {
  const totalSpan = 8 * COL_STEP;
  return (CANVAS_W - totalSpan) / 2 + slotIndex * COL_STEP;
}

function playPegClink(stepIndex) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!playPegClink._ctx || playPegClink._ctx.state === 'closed') {
      playPegClink._ctx = new Ctx();
    }
    const ctx = playPegClink._ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const base = 520 + stepIndex * 65;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.04);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch { /* audio optional */ }
}

function playWinFanfare(isJackpot) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = isJackpot ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isJackpot ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.065, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.35);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.38);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1100);
  } catch { /* audio optional */ }
}

export function PokerPlinkoModal({ initialStatus, onClose, onStatusChange }) {
  const [st, setSt] = useState(initialStatus || null);
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [err, setErr] = useState('');
  const [reveal, setReveal] = useState(null);
  const [hitSlot, setHitSlot] = useState(null);

  const canvasRef = useRef(null);
  const animRef = useRef({ active: false, raf: 0, sparks: [], flashes: new Map(), chip: null, trail: [] });

  useEffect(() => {
    let alive = true;
    api('GET', '/poker-status').then((d) => {
      if (alive && d) {
        setSt(d);
        onStatusChange?.(d);
      }
    }).catch(() => {});
    return () => {
      alive = false;
      if (animRef.current.raf) cancelAnimationFrame(animRef.current.raf);
    };
  }, []);

  // Draw static / animated Plinko board
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    function drawFrame() {
      const a = animRef.current;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle golden drop funnel at top center
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 214, 122, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(CANVAS_W / 2 - 22, 4);
      ctx.lineTo(CANVAS_W / 2 - 11, 22);
      ctx.moveTo(CANVAS_W / 2 + 22, 4);
      ctx.lineTo(CANVAS_W / 2 + 11, 22);
      ctx.stroke();

      // Subtle guide diamond shimmer
      const grad = ctx.createRadialGradient(CANVAS_W / 2, 145, 16, CANVAS_W / 2, 145, 260);
      grad.addColorStop(0, 'rgba(255, 198, 78, 0.08)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Slot divider walls along bottom
      ctx.strokeStyle = 'rgba(226, 178, 78, 0.32)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 9; i++) {
        const x = slotX(0) - COL_STEP / 2 + i * COL_STEP;
        ctx.beginPath();
        ctx.moveTo(x, BOTTOM_Y - 12);
        ctx.lineTo(x, CANVAS_H);
        ctx.stroke();
      }

      // Draw 8 rows of gleaming brass pegs
      const now = performance.now();
      for (let r = 0; r < ROWS; r++) {
        const count = r + 3;
        for (let c = 0; c < count; c++) {
          const { x, y } = pegPos(r, c);
          const key = `${r}:${c}`;
          const hitAt = a.flashes.get(key) || 0;
          const glow = hitAt ? Math.max(0, 1 - (now - hitAt) / 380) : 0;

          if (glow > 0) {
            ctx.beginPath();
            ctx.arc(x, y, 6 + glow * 8, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 214, 92, ${(glow * 0.55).toFixed(2)})`;
            ctx.fill();
          }

          const pg = ctx.createRadialGradient(x - 1.5, y - 1.5, 1, x, y, 5.5);
          pg.addColorStop(0, glow > 0.2 ? '#ffffff' : '#fff0b8');
          pg.addColorStop(0.55, glow > 0.2 ? '#ffd24c' : '#d69c32');
          pg.addColorStop(1, '#6e450c');
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fillStyle = pg;
          ctx.fill();
        }
      }

      // Draw sparks
      for (let i = a.sparks.length - 1; i >= 0; i--) {
        const sp = a.sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.14;
        sp.life -= 0.035;
        if (sp.life <= 0) {
          a.sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(1, sp.size * sp.life), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 224, 118, ${sp.life.toFixed(2)})`;
        ctx.fill();
      }

      // Draw chip motion trail
      if (a.trail.length > 1) {
        for (let i = 0; i < a.trail.length; i++) {
          const pt = a.trail[i];
          const alpha = ((i + 1) / a.trail.length) * 0.35;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6 + (i / a.trail.length) * 4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 196, 66, ${alpha.toFixed(2)})`;
          ctx.fill();
        }
      }

      // Draw Vegas poker chip puck (either resting in funnel or bouncing)
      const chip = a.chip || { x: CANVAS_W / 2, y: 18, rot: 0 };
      ctx.save();
      ctx.translate(chip.x, chip.y);
      ctx.rotate(chip.rot || 0);
      // Outer gold rim
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd974';
      ctx.shadowColor = 'rgba(255, 180, 48, 0.75)';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      // Crimson center
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fillStyle = '#b91e14';
      ctx.fill();
      // Dashed edge stripes
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Center star
      ctx.fillStyle = '#ffe590';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 0.5);
      ctx.restore();

      ctx.restore();
    }

    drawFrame();
    animRef.current.drawFrame = drawFrame;
  }, [st?.plinkoPreviewLevel]);

  function runChipDrop(path, slotIndex, onDone) {
    // Build exact waypoints from funnel -> each of 8 peg hits -> final slot bin
    const waypoints = [{ x: CANVAS_W / 2, y: 18, peg: null }];
    let rights = 0;
    for (let r = 0; r < ROWS; r++) {
      // Peg hit at row r, col = 1 + rights (center peg of row 0 is col 1 of 3)
      const col = 1 + rights;
      const p = pegPos(r, col);
      waypoints.push({ x: p.x, y: p.y - 11, peg: { r, c: col, x: p.x, y: p.y } });
      if (path[r] === 'R') rights += 1;
    }
    waypoints.push({ x: slotX(slotIndex), y: BOTTOM_Y + 6, peg: null });

    const a = animRef.current;
    if (a.raf) cancelAnimationFrame(a.raf);
    a.sparks = [];
    a.flashes = new Map();
    a.trail = [];
    a.active = true;

    const segDuration = 195; // ms per bounce
    let segIdx = 0;
    let segStart = performance.now();

    function spawnSparks(x, y, count = 8) {
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI * Math.random();
        const spd = 1.2 + Math.random() * 2.6;
        a.sparks.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.8, size: 2.2 + Math.random() * 1.8, life: 1 });
      }
    }

    function step(now) {
      const elapsed = now - segStart;
      const t = Math.min(1, elapsed / segDuration);
      const from = waypoints[segIdx];
      const to = waypoints[segIdx + 1];

      // Smooth horizontal lerp + gravity-arc bounce curve
      const easeX = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = from.x + (to.x - from.x) * easeX;
      const arcLift = segIdx > 0 ? Math.sin(t * Math.PI) * 14 : 0;
      const y = from.y + (to.y - from.y) * (t * t * 0.75 + t * 0.25) - arcLift;

      a.chip = { x, y, rot: (segIdx + t) * (to.x >= from.x ? 1.1 : -1.1) };
      a.trail.push({ x, y });
      if (a.trail.length > 10) a.trail.shift();

      a.drawFrame?.();

      if (t >= 1) {
        if (to.peg) {
          a.flashes.set(`${to.peg.r}:${to.peg.c}`, now);
          spawnSparks(to.peg.x, to.peg.y, 9);
          playPegClink(segIdx);
        }
        segIdx += 1;
        segStart = now;
        if (segIdx >= waypoints.length - 1) {
          spawnSparks(to.x, to.y, 18);
          a.active = false;
          // Let sparks finish fading for ~300ms
          const endUntil = now + 360;
          function tail(tNow) {
            a.drawFrame?.();
            if (tNow < endUntil) a.raf = requestAnimationFrame(tail);
          }
          a.raf = requestAnimationFrame(tail);
          onDone();
          return;
        }
      }
      a.raf = requestAnimationFrame(step);
    }

    a.raf = requestAnimationFrame(step);
  }

  const nextReward = st?.pendingRewards?.[0] || null;
  const board = reveal?.board || st?.plinkoBoard || [];
  const lumpSum = nextReward?.lumpSum || st?.plinkoLumpSum || 3000;
  const topPrize = board[0]?.cash || lumpSum * 3;

  async function handleClaim(mode) {
    if (!nextReward || busy || dropping) return;
    setBusy(true);
    setErr('');
    setReveal(null);
    setHitSlot(null);
    try {
      const res = await api('POST', '/poker-status/claim', { mode, rewardId: nextReward.id });
      if (mode === 'plinko' && res?.outcome?.path) {
        setDropping(true);
        runChipDrop(res.outcome.path, res.outcome.slotIndex, () => {
          setDropping(false);
          setBusy(false);
          setHitSlot(res.outcome.slotIndex);
          setReveal(res.outcome);
          if (res.status) {
            setSt(res.status);
            onStatusChange?.(res.status);
          }
          playWinFanfare(res.outcome.slotIndex === 0 || res.outcome.slotIndex === 8);
          refreshSession();
        });
      } else {
        setReveal(res.outcome);
        if (res.status) {
          setSt(res.status);
          onStatusChange?.(res.status);
        }
        playWinFanfare(false);
        refreshSession();
        setBusy(false);
      }
    } catch (e) {
      setErr(e?.message || 'Could not claim prize.');
      setBusy(false);
      setDropping(false);
    }
  }

  return (
    <div className="pp-backdrop" role="dialog" aria-modal="true" aria-label="Poker Status Plinko" onClick={(e) => { if (e.target === e.currentTarget && !dropping) onClose?.(); }}>
      <div className="pp-modal" data-test="poker-plinko-modal">
        <div className="pp-top">
          <div>
            <p className="pp-kicker">
              {nextReward ? `Level ${nextReward.level} Unlocked · ${nextReward.title}` : `Poker Status · Level ${st?.level || 1} ${st?.title || ''}`}
            </p>
            <h2 className="pp-h2">
              {nextReward ? 'Choose Your Level-Up Prize' : 'High-Limit Poker Plinko'}
            </h2>
            <p className="pp-sub">
              {nextReward
                ? `Take ${money(lumpSum)} guaranteed cash right now, or drop the Plinko chip (same ${money(lumpSum)} cash average — up to ${money(topPrize)} + exclusive loot!).`
                : `Win ${money(st?.remaining || 0)} more in real-money poker hands to reach Level ${st?.nextLevel || 2} and unlock ${money(lumpSum)} or Plinko.`}
            </p>
          </div>
          <button type="button" className="pp-close" aria-label="Close" disabled={dropping} onClick={onClose}>✕</button>
        </div>

        {nextReward && (
          <div className="pp-choices">
            <button
              type="button"
              className="pp-choice lump"
              disabled={busy || dropping}
              data-test="plinko-take-lump"
              onClick={() => handleClaim('lump')}
            >
              <span className="pp-choice-k">Guaranteed Cash</span>
              <span className="pp-choice-v">Take {money(lumpSum)} Now</span>
              <span className="pp-choice-d">Instant bankroll payout. Zero variance.</span>
            </button>
            <button
              type="button"
              className="pp-choice plinko"
              disabled={busy || dropping}
              data-test="plinko-drop-chip"
              onClick={() => handleClaim('plinko')}
            >
              <span className="pp-choice-k">High-Variance Vegas Drop</span>
              <span className="pp-choice-v">{dropping ? 'Chip Dropping…' : `Drop Plinko Chip · Up to ${money(topPrize)}`}</span>
              <span className="pp-choice-d">Same {money(lumpSum)} cash avg + Diamond Pickaxe, Cool Snails, Bug Gear &amp; Tobacco!</span>
            </button>
          </div>
        )}

        <div className="pp-board-frame">
          <canvas ref={canvasRef} width={CANVAS_W} height={CANVAS_H} className="pp-canvas" />
          <div className="pp-bins" data-test="plinko-bins">
            {board.map((s) => (
              <div
                key={s.index}
                className={`pp-bin k-${s.kind}${hitSlot === s.index ? ' hit' : ''}`}
                title={`${money(s.cash)} (${s.oddsPct}% odds)${s.bonusKind ? ` + ${s.badge}` : ''}`}
              >
                <span className="pp-bin-ico" aria-hidden="true">{s.emoji}</span>
                <span className="pp-bin-cash">{s.cashShort}</span>
                <span className="pp-bin-tag">{s.kind === 'jackpot' ? 'MAX' : s.short}</span>
              </div>
            ))}
          </div>
        </div>

        {reveal && (
          <div className="pp-reveal" role="status" data-test="plinko-reveal">
            <div>
              <div className="pp-reveal-k">
                {reveal.mode === 'lump' ? 'Lump Sum Credited' : reveal.slotIndex === 0 || reveal.slotIndex === 8 ? '✦ OUTER-EDGE JACKPOT!' : 'Plinko Prize Won'}
              </div>
              <div className="pp-reveal-v">{reveal.label}</div>
              <div className="pp-reveal-d">{reveal.detail}</div>
            </div>
            {st?.unclaimedCount > 0 ? (
              <span className="ps-lvl-badge">{st.unclaimedCount} More Prize{st.unclaimedCount === 1 ? '' : 's'} Ready!</span>
            ) : (
              <button type="button" className="ps-cta" onClick={onClose}>Back to Action</button>
            )}
          </div>
        )}

        {err && <p className="pp-err" role="alert">{err}</p>}

        <div className="pp-legend">
          <span className="pp-leg-item">💎 <b>{money(topPrize)}</b> Jackpot</span>
          <span className="pp-leg-item">⛏️ <b>Diamond Pickaxe</b> (12× speed, +15% acid)</span>
          <span className="pp-leg-item">🐌 <b>Cool Snails</b> (Golden Cowrie, Emerald &amp; rare)</span>
          <span className="pp-leg-item">🛡️ <b>Bug Gear</b></span>
          <span className="pp-leg-item">🚬 <b>Smoke Shop Tobacco</b></span>
        </div>
      </div>
    </div>
  );
}
