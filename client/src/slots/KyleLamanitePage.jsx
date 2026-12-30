// "Kyle the Lamanite" slot machine (play money only).
// Reuses Tootin' Weenies' exact 243-ways math & features with Kyle portrait symbols and the Friberg hero art.
// Zero scrolling at any viewport size; touch controls gated strictly on (pointer: coarse).
import React, { useEffect, useRef, useState } from 'react';
import { api, useSession, refreshSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { useMedia } from '../ui.jsx';
import { KyleSym, KYLE_ASSETS, KYLE_NAMES, RebukeWave } from './kyleArt.jsx';
import { sfx, isMuted, setMuted, unlockSfx } from './sfx.js';
import { useAutoSpin, AutoSpinBar } from './AutoSpin.jsx';
import { markSlotRequest } from './autoSpin.js';
import { PotBar, PickEm, useJackpotPoll } from './Progressive.jsx';
import { DailySpinPill, EngagementModal, FindToast, SecretOverlay } from './Engagement.jsx';
import './kyleLamanite.css';

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const FILL = [
  'bow', 'sling', 'bracer', 'cimeter',
  'kyle_prom', 'kyle_bolo', 'kyle_boat',
  'kyle_whitecap', 'kyle_buzz', 'kyle_shades',
  'kyle_wild', 'kyle_coin', 'kyle_rebuke',
];
const rand = () => FILL[Math.floor(Math.random() * FILL.length)];
const START = [
  'bow', 'kyle_whitecap', 'kyle_prom',
  'sling', 'kyle_buzz', 'kyle_bolo',
  'bracer', 'kyle_wild', 'kyle_boat',
  'cimeter', 'kyle_shades', 'kyle_rebuke',
  'bow', 'kyle_coin', 'kyle_prom',
];
const LEVEL_NAME = ['', 'Camp', 'Captain Kyle', "Murmurin' Kyle", 'RED-SHADES KYLE'];
const PAY_ORDER = [
  'kyle_shades', 'kyle_buzz', 'kyle_whitecap',
  'kyle_boat', 'kyle_bolo', 'kyle_prom',
  'cimeter', 'bracer', 'sling', 'bow',
];

function winCells(grid, wins) {
  const on = new Set();
  for (const w of wins || []) {
    for (let r = 0; r < w.n; r++) {
      for (let k = 0; k < 3; k++) {
        const s = grid[r * 3 + k];
        if (s === w.sym || s === 'kyle_wild') on.add(r * 3 + k);
      }
    }
  }
  return on;
}

const RIBBON = new Set(['rebuke', 'stash', 'free']);
function bigLabel(x) {
  return x >= 100 ? 'EPIC WIN' : x >= 50 ? 'MEGA WIN' : x >= 25 ? 'HUGE WIN' : x >= 10 ? 'BIG WIN' : null;
}

export default function KyleLamanitePage() {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [bet, setBet] = useState(() => Number(localStorage.getItem('bba.kyleSlots.bet')) || 1);
  const [grid, setGrid] = useState(START);
  const [vals, setVals] = useState(Array(15).fill(null));
  const [spinning, setSpinning] = useState([]);
  const [anticipateReel, setAnticipateReel] = useState(-1);
  const [secretHit, setSecretHit] = useState(null);
  const [engTab, setEngTab] = useState(null);
  const [findToast, setFindToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [glow, setGlow] = useState(new Set());
  const [fx, setFx] = useState({});
  const [wave, setWave] = useState(false);
  const [banner, setBanner] = useState(null);
  const [hud, setHud] = useState(null);
  const [trig, setTrig] = useState(new Set());
  const [shownWin, setShownWin] = useState(null);
  const [win, setWin] = useState(null);
  const [cash, setCash] = useState(null);
  const [muted, setMute] = useState(isMuted());
  const [modal, setModal] = useState(null);
  const [now, setNow] = useState(Date.now());
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [jp, setJp] = useState(null);
  const [hotPot, setHotPot] = useState(null);
  const [bonus, setBonus] = useState(null);
  const skip = useRef(false);
  const alive = useRef(true);
  const autoRef = useRef(null);
  const stageRef = useRef(null);
  const [cell, setCell] = useState(0);

  useEffect(() => {
    document.title = "Kyle the Lamanite · Buffalo Bill's Academy";
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!me) return;
    api('GET', '/slots/kyle-the-lamanite')
      .then((d) => {
        if (!alive.current) return;
        setV(d);
        setCash(d.bankroll);
        setJp(d.progressive || null);
        if (d.maxBet && bet > d.maxBet) setBet(d.maxBet);
      })
      .catch((e) => setErr(e.message));
  }, [me?.id]);

  useJackpotPoll(
    (all) => setJp(all['kyle-the-lamanite']),
    { paused: !me || busy || !!bonus },
  );

  // Fit 5x3 reels strictly inside stageRef with zero scrolling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const c = Math.floor(Math.min((w - 48) / 5, (h - 54) / 3));
      setCell(Math.max(40, Math.min(114, c)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, [!!v]);

  useEffect(() => {
    if (!v?.breakUntil) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [v?.breakUntil]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' && !modal && !engTab && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (busy) skip.current = true;
        else doSpin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const wait = (ms) => new Promise((res) => {
    if (skip.current || reduced) return res();
    const step = 40;
    let left = ms;
    const tick = () => {
      if (!alive.current || skip.current || left <= 0) return res();
      const d = Math.min(step, left);
      left -= d;
      setTimeout(tick, d);
    };
    tick();
  });
  const play = (fn, ...a) => { if (!skip.current && typeof fn === 'function') fn(...a); };

  function showToast(msg) {
    setFindToast(msg);
    setTimeout(() => setFindToast((cur) => (cur === msg ? '' : cur)), 3400);
  }

  function stepBet(dir) {
    if (!v) return;
    const allowed = v.bets.filter((b) => b <= Math.max(1, v.maxBet));
    const idx = Math.max(0, allowed.indexOf(bet));
    const next = allowed[Math.max(0, Math.min(allowed.length - 1, idx + dir))] || 1;
    setBet(next);
    localStorage.setItem('bba.kyleSlots.bet', String(next));
  }

  async function spinReels(finalGrid, finalVals, { feature = false } = {}) {
    setGlow(new Set());
    setTrig(new Set());
    setFx({});
    setSpinning([0, 1, 2, 3, 4]);
    play(sfx.spin);
    const fast = skip.current || reduced || autoRef.current?.turbo;
    const baseMs = fast ? 60 : feature ? 240 : 300;
    let scatterCount = 0;
    for (let r = 0; r < 5; r++) {
      const wantAntic = !fast && !feature && r >= 2 && scatterCount >= 2;
      if (wantAntic) {
        setAnticipateReel(r);
        play(sfx.tease, r);
      }
      await wait(wantAntic ? 640 : baseMs + r * (fast ? 15 : 85));
      setAnticipateReel(-1);
      setGrid((prev) => {
        const next = [...prev];
        for (let k = 0; k < 3; k++) next[r * 3 + k] = finalGrid[r * 3 + k];
        return next;
      });
      setVals((prev) => {
        const next = [...prev];
        for (let k = 0; k < 3; k++) next[r * 3 + k] = finalVals[r * 3 + k];
        return next;
      });
      setSpinning((prev) => prev.filter((x) => x !== r));
      let hasScat = false;
      for (let k = 0; k < 3; k++) {
        if (finalGrid[r * 3 + k] === 'kyle_rebuke') { scatterCount++; hasScat = true; }
      }
      play(hasScat ? sfx.trigger : sfx.stop, r);
    }
  }

  async function countUp(total) {
    if (skip.current || reduced) { setShownWin(total); return; }
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      if (skip.current) break;
      setShownWin(Math.round((total * i) / steps * 100) / 100);
      if (i % 2 === 0) play(sfx.tick, i);
      await wait(i < steps ? 42 : 0);
    }
    setShownWin(total);
  }

  async function replayResult(r, effectiveBet) {
    const res = r.result;
    const hit = r.progressiveWin;
    const pots = r.progressive;
    const amt = (x) => Math.round(x * effectiveBet * 100) / 100;
    let running = 0;
    setHotPot(null);
    setSecretHit(null);
    setWin(null);
    setShownWin(null);
    try {
      await spinReels(res.grid, res.vals);
      if (res.baseX > 0) {
        running += res.baseX;
        setGlow(winCells(res.grid, res.wins));
        setWin({ amount: amt(running) });
        play(sfx.win, res.baseX);
        await wait(650);
      }

      // Feature 1: The Great Rebuke
      if (res.toot) {
        const t = res.toot;
        setBanner({ title: 'THE GREAT REBUKE!', sub: 'Kyle gets rebuked — mid-tier Kyles upgrade to top-tier!', kind: 'rebuke', short: 'Rebuke!' });
        play(sfx.drop);
        await wait(450);
        const dropFx = {};
        for (const i of t.dropped) dropFx[i] = 'drop';
        setGrid(t.withHouses);
        setFx(dropFx);
        await wait(520);
        setWave(true);
        play(sfx.toot);
        const brokeFx = {};
        for (const i of t.blown) brokeFx[i] = 'broken';
        setFx(brokeFx);
        await wait(460);
        setWave(false);
        const revFx = {};
        for (const i of t.blown) revFx[i] = 'reveal';
        setGrid(t.grid);
        setFx(revFx);
        setGlow(winCells(t.grid, t.wins));
        running += t.x;
        setWin({ amount: amt(running) });
        if (t.x > 0) play(sfx.win, t.x);
        await wait(1100);
        setBanner(null);
        setFx({});
      }

      // Feature 2: Lamanite Hoard (Hold & Spin)
      if (res.stash) {
        const st = res.stash;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_coin') trigCells.add(i); });
        setTrig(trigCells);
        setBanner({ title: 'LAMANITE HOARD!', sub: '3 respins · Every Upside-Down Kyle sticks & resets', kind: 'stash', short: 'Hoard!' });
        play(sfx.trigger);
        await wait(1100);
        setTrig(new Set());
        let curGrid = res.grid.map((s, i) => (st.start[i] !== null ? 'kyle_coin' : s));
        let curVals = [...st.start];
        const heldFx = {};
        curVals.forEach((val, i) => { if (val !== null) heldFx[i] = 'held'; });
        setGrid(curGrid);
        setVals(curVals);
        setFx(heldFx);
        setHud({ kind: 'stash', left: 3, count: curVals.filter((x) => x !== null).length });
        for (const step of st.steps) {
          setSpinning([0, 1, 2, 3, 4]);
          play(sfx.spin);
          await wait(340);
          const nextGrid = [...curGrid];
          const nextVals = [...curVals];
          const stepFx = { ...heldFx };
          for (const a of step.add) {
            nextGrid[a.cell] = 'kyle_coin';
            nextVals[a.cell] = a.v;
            heldFx[a.cell] = 'held';
            stepFx[a.cell] = 'held new';
          }
          curGrid = nextGrid;
          curVals = nextVals;
          setSpinning([]);
          setGrid(curGrid);
          setVals(curVals);
          setFx(stepFx);
          if (step.add.length) play(sfx.acorn);
          setHud({ kind: 'stash', left: step.left, count: curVals.filter((x) => x !== null).length });
          await wait(step.add.length ? 560 : 340);
        }
        running += st.x;
        setWin({ amount: amt(running) });
        if (st.full) {
          setBanner({ title: 'FULL HOARD · GRAND 1000×!', sub: money(amt(st.x)), kind: 'big' });
          play(sfx.big);
          await wait(1600);
        }
        setBanner(null);
        setHud(null);
        setFx({});
      }

      // Feature 3: Wilderness Upgrade Free Spins
      if (res.free) {
        const f = res.free;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_rebuke') trigCells.add(i); });
        setTrig(trigCells);
        setBanner({ title: 'WILDERNESS FREE SPINS!', sub: `${f.spins.length} free spins · Mid Kyles upgrade your symbols`, kind: 'free', short: 'Free Spins!' });
        play(sfx.trigger);
        await wait(1200);
        setBanner(null);
        setTrig(new Set());
        let level = 1;
        let tot = 0;
        for (const s of f.spins) {
          setHud({ kind: 'free', left: s.left + 1, level, meter: s.meter, total: tot });
          await spinReels(s.shown, Array(15).fill(null), { feature: true });
          tot += s.x;
          setGlow(winCells(s.shown, s.wins));
          if (s.x > 0) play(sfx.win, s.x);
          setHud({ kind: 'free', left: s.left, level, meter: s.meter, total: tot });
          await wait(s.x > 0 ? 740 : 420);
          if (s.up) {
            level = s.level;
            setWave(true);
            play(sfx.level);
            setBanner({
              title: `Level ${level}: ${LEVEL_NAME[level]}!`,
              sub: level === 4 ? 'Every mid Kyle becomes Red-Shades Kyle (Wild on middle reel)!' : `All mid Kyles upgraded · +${2 * s.up} spins`,
              kind: 'free',
              short: `+${2 * s.up} spins!`,
            });
            await wait(1150);
            setWave(false);
            setBanner(null);
          }
        }
        running += f.x;
        setWin({ amount: amt(running) });
        await wait(450);
      }

      const total = r.win;
      const label = bigLabel(r.x);
      setWin({ amount: total, label });
      if (total > 0) await countUp(total);
      if (label) {
        play(sfx.big);
        setBanner({ title: label, sub: `${money(total)} · ${Math.round(r.x * 10) / 10}× your bet`, kind: 'big' });
        skip.current = false;
        await wait(1900);
        setBanner(null);
      }
      if (r.secretSymbol) {
        setSecretHit({ ...r.secretSymbol, cell: 7 });
        play(sfx.secret);
        setBanner({ title: `✦ ${r.secretSymbol.name.toUpperCase()}!`, sub: `Ultra-rare secret symbol · +${money(r.secretSymbol.prize)}`, kind: 'big' });
        await wait(1700);
        setBanner(null);
      }
      if (hit) {
        skip.current = false;
        sfx.jackpotTrigger();
        setBanner({ title: 'PROGRESSIVE BONUS!', sub: 'Match 3 to win a pot', kind: 'big' });
        await wait(1400);
        setBanner(null);
        await new Promise((done) => setBonus({ ...hit, bankroll: r.bankroll, pots, done }));
        setBonus(null);
        setJp(r.progressive);
        setHotPot(hit.tier);
      }
    } finally {
      skip.current = false;
      setBusy(false);
      setWave(false);
      setHud(null);
      setTrig(new Set());
      setShownWin(null);
      setAnticipateReel(-1);
      setCash(r.bankroll);
      setV((x) => ({
        ...x,
        bankroll: r.bankroll,
        maxBet: r.maxBet,
        session: r.session,
        breakUntil: r.breakUntil,
        engagement: r.engagement
          ? {
              ...x.engagement,
              daily: r.engagement.daily || x.engagement?.daily,
              equippedTitle: r.engagement.equippedTitle ?? x.engagement?.equippedTitle,
            }
          : x.engagement,
      }));
      if (r.engagement?.newTitles?.length) {
        const nt = r.engagement.newTitles[0];
        showToast(`${nt.badge} Title Unlocked: ${nt.title}!`);
      } else if (r.engagement?.newFinds?.length) {
        showToast(`✦ New Collection Find: ${r.engagement.newFinds[0].name}`);
      }
      setWin({
        amount: Math.round((r.win + (hit?.amount || 0) + (r.secretSymbol?.prize || 0)) * 100) / 100,
        label: r.secretSymbol ? 'SECRET FIND' : bigLabel(r.x),
      });
      refreshSession();
      if (r.breakUntil) setModal({ kind: 'break', data: { until: r.breakUntil, summary: r.reality } });
      else if (r.reality) setModal({ kind: 'reality', data: r.reality });
    }
    return r;
  }

  async function doSpin(autoOpts) {
    if (!v || busy) return null;
    if (v.breakUntil && v.breakUntil > Date.now()) {
      setModal({ kind: 'break', data: { until: v.breakUntil } });
      return null;
    }
    unlockSfx();
    setErr('');
    setBusy(true);
    skip.current = false;
    try {
      const isAuto = !!autoOpts?.auto;
      if (isAuto) markSlotRequest();
      const r = await api('POST', '/slots/kyle-the-lamanite/spin', { bet, auto: isAuto });
      return await replayResult(r, bet);
    } catch (e) {
      setBusy(false);
      setErr(e.message || 'Spin failed');
      if (e.until) setV((x) => (x ? { ...x, breakUntil: e.until } : x));
      return null;
    }
  }

  async function doDailyFreeSpin() {
    if (!v || busy) return;
    unlockSfx();
    setErr('');
    setBusy(true);
    skip.current = false;
    try {
      const r = await api('POST', '/slots/daily-spin', { machine: 'kyle-the-lamanite' });
      await replayResult(r, r.bet || 1);
    } catch (e) {
      setBusy(false);
      setErr(e.message || 'Could not claim daily spin');
    }
  }

  async function endSession() {
    if (busy) return;
    try {
      const r = await api('POST', '/slots/kyle-the-lamanite/end');
      setV((x) => (x ? { ...x, session: null, bankroll: r.bankroll } : x));
      setCash(r.bankroll);
      if (r.summary) setModal({ kind: 'summary', data: r.summary });
    } catch (e) {
      setErr(e.message);
    }
  }

  const auto = useAutoSpin({
    spin: (run) => autoSpinCall.current(run),
    balance: cash ?? v?.bankroll ?? 0,
    maxBet: v?.maxBet || 0,
    bet,
    playerId: me?.id,
    unlock: unlockSfx,
    blocked: !!modal || !!engTab,
  });
  const autoSpinCall = useRef(null);
  autoSpinCall.current = doSpin;
  autoRef.current = auto;

  if (!me) return <SignIn />;
  if (!v) return <div className="screen kyle-slots"><div className="kl-wrap">{err ? <div className="kl-err">{err}</div> : <div className="kl-note">Loading Kyle the Lamanite…</div>}</div></div>;

  const s = v.session;
  const onBreak = v.breakUntil && v.breakUntil > now;
  const dispWin = shownWin !== null ? shownWin : win?.amount;

  return (
    <div className={`screen kyle-slots ${reduced ? 'rm' : ''}`} data-test="kyle-slots-page">
      <div className="kl-wrap">
        <header className="kl-head">
          <div className="kl-head-l">
            <button
              type="button"
              className="btn ghost small"
              onClick={() => navigate('/slots')}
              disabled={busy || auto.locked}
              data-test="back-to-slots-room"
            >
              ← Parlor
            </button>
            <div className="kl-title-block">
              <h1 className="kl-title">Kyle the Lamanite</h1>
              <span className="kl-sub">243 Ways · $1–$100</span>
            </div>
          </div>
          <div className="kl-head-r">
            {v.engagement?.enabled && (
              <>
                <DailySpinPill daily={v.engagement.daily} disabled={busy || auto.locked} onClaim={doDailyFreeSpin} onOpenInfo={() => setEngTab('daily')} />
                <button type="button" className="btn ghost small se-icon-btn" onClick={() => setEngTab('leaderboard')} disabled={busy || auto.locked} aria-label="Weekly leaderboard" title="Weekly leaderboard" data-test="slots-board-btn">🏆</button>
                <button type="button" className="btn ghost small se-icon-btn" onClick={() => setEngTab('collections')} disabled={busy || auto.locked} aria-label="Symbol collections" title="Symbol collections" data-test="slots-col-btn">✦</button>
              </>
            )}
            <span className="kl-cash num" data-test="slots-cash" title="Your bankroll (play money)">{money(cash ?? v.bankroll)}</span>
            <button type="button" className="btn ghost small" onClick={() => { const m = !muted; setMuted(m); setMute(m); }} aria-pressed={muted} aria-label={muted ? 'Unmute' : 'Mute'} data-test="slots-mute">{muted ? '🔇' : '🔊'}</button>
            <button type="button" className="btn ghost small" onClick={() => setModal({ kind: 'pays' })} disabled={busy || auto.locked} aria-label="How it pays" data-test="slots-pays">?</button>
            <button type="button" className="btn ghost small" onClick={endSession} disabled={busy || auto.locked || !s} data-test="slots-end">End</button>
          </div>
        </header>

        {/* Editorial Friberg Hero Marquee — full un-distorted painting */}
        <div className="kl-marquee" data-test="kyle-marquee">
          <div className="kl-marquee-copy">
            <b>KYLE THE LAMANITE</b>
            <span>The Great Rebuke · Lamanite Hoard · Wilderness Free Spins</span>
          </div>
          <div className="kl-marquee-art">
            <img src={KYLE_ASSETS.hero} alt="Kyle the Lamanite — Hero Artwork" className="kl-marquee-img" draggable={false} />
          </div>
          <span className="kl-marquee-pill">243 WAYS</span>
        </div>

        <PotBar theme="squatch" jp={jp} hot={hotPot} />

        {err && <div className="kl-err" role="alert">{err}</div>}

        <div className="kl-stage" ref={stageRef}>
          <div className="kl-stack">
            {banner && RIBBON.has(banner.kind) && (
              <div className={`kl-ribbon b-${banner.kind}`} role="status" data-test="slots-banner">
                <b>{banner.title}</b>
                {banner.sub && <span className={banner.short ? 'kl-ribbon-long' : ''}>{banner.sub}</span>}
                {banner.short && <span className="kl-ribbon-short">{banner.short}</span>}
              </div>
            )}
            <div
              className={`kl-machine ${hud?.kind === 'free' ? 'free' : ''}`}
              style={{ '--cell': `${cell}px`, visibility: cell ? 'visible' : 'hidden' }}
              data-test="slots-machine"
            >
              {[0, 1, 2, 3, 4].map((r) => (
                <div
                  key={r}
                  className={`kl-reel ${spinning.includes(r) ? 'spin' : ''} ${anticipateReel === r ? 'anticipate' : ''}`}
                  data-anticipate={anticipateReel === r ? '1' : undefined}
                >
                  {[0, 1, 2].map((k) => {
                    const i = r * 3 + k;
                    const spinNow = spinning.includes(r) && !String(fx[i] || '').includes('held');
                    const sym = spinNow ? (reduced ? grid[i] : rand()) : grid[i];
                    return (
                      <div
                        key={k}
                        className={`kl-cell ${glow.has(i) ? 'glow' : ''} ${trig.has(i) && !spinNow ? 'trig' : ''} ${fx[i] || ''} s-${sym}`}
                        data-sym={sym}
                        data-cell={i}
                      >
                        <KyleSym s={sym} v={spinNow ? null : vals[i]} />
                        {secretHit && secretHit.cell === i && !spinNow && <SecretOverlay secret={secretHit} />}
                      </div>
                    );
                  })}
                </div>
              ))}
              {wave && <RebukeWave />}
              {banner && !RIBBON.has(banner.kind) && (
                <div className={`kl-banner b-${banner.kind}`} role="status" data-test="slots-banner">
                  <b>{banner.title}</b>
                  {banner.sub && <span>{banner.sub}</span>}
                </div>
              )}
            </div>
            {hud && (
              <div className="kl-hud" data-test="slots-hud">
                {hud.kind === 'stash'
                  ? <><span>Respins: {hud.left}</span><span>Hoard: {hud.count}/15</span></>
                  : <><span>Free Spins: {hud.left}</span><span>Lv.{hud.level} {LEVEL_NAME[hud.level]}</span><span>Total: {Math.round(hud.total * 10) / 10}×</span></>}
              </div>
            )}
          </div>
        </div>

        <footer className="kl-controls">
          <div className="kl-bet">
            <span className="kl-bet-lbl">Bet</span>
            <button type="button" className="btn ghost small" onClick={() => stepBet(-1)} disabled={busy || auto.locked || bet <= 1} aria-label="Decrease bet" data-test="bet-down">−</button>
            <span className="kl-bet-val num" data-test="bet-val">${bet}</span>
            <button type="button" className="btn ghost small" onClick={() => stepBet(1)} disabled={busy || auto.locked || bet >= (v.maxBet || 1)} aria-label="Increase bet" data-test="bet-up">+</button>
          </div>

          <div className="kl-win num" data-test="slots-win">
            {dispWin > 0 ? `${win?.label ? `${win.label} · ` : 'Win '}${money(dispWin)}` : 'Ready to spin'}
          </div>

          <div className="kl-sess num">
            {s ? `${s.spins} spins · ${s.net >= 0 ? '+' : ''}${money(s.net)}` : '243 ways'}
          </div>

          <button
            type="button"
            className={`kl-spin ${busy ? 'skip' : ''}`}
            onClick={() => (busy ? (skip.current = true) : doSpin())}
            disabled={(!busy && (auto.locked || onBreak || !v.maxBet))}
            data-test="slots-spin"
          >
            {busy ? 'SKIP' : onBreak ? 'ON BREAK' : 'SPIN'}
          </button>
        </footer>

        <AutoSpinBar auto={auto} busy={busy} disabled={onBreak || !v.maxBet} />
        <div className="kl-note">{v.note}</div>
      </div>

      {bonus && <PickEm bonus={bonus} theme="squatch" />}
      {findToast && <FindToast text={findToast} />}
      {engTab && (
        <EngagementModal
          initialTab={engTab}
          machine="kyle-the-lamanite"
          onClose={() => setEngTab(null)}
          onClaimDaily={() => { setEngTab(null); doDailyFreeSpin(); }}
        />
      )}

      {modal && (
        <div className="modal-bg" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} data-test="slots-modal">
            {modal.kind === 'pays' && (
              <>
                <h2 style={{ marginTop: 0 }}>Kyle the Lamanite — Paytable</h2>
                <p style={{ fontSize: 12.5, opacity: 0.85, margin: '4px 0 8px' }}>
                  243 ways to win (left to right). Exact same math &amp; RTP as Tootin&apos; Weenies.
                  3+ <strong>The Rebuke</strong> scatters trigger Wilderness Free Spins; 6+ <strong>Upside-Down Kyle</strong> medallions trigger Lamanite Hoard Hold &amp; Spin; random <strong>Great Rebuke</strong> upgrades all mid-tier Kyles.
                </p>
                <div className="kl-pays-grid">
                  {PAY_ORDER.map((sym) => {
                    const p = v.paytable?.[sym] || [0, 0, 0];
                    return (
                      <div key={sym} className="kl-pay-row">
                        <div className="kl-pay-ico"><KyleSym s={sym} compact /></div>
                        <div className="kl-pay-txt">
                          <b>{KYLE_NAMES[sym]}</b>
                          <small>3: {p[0]}× · 4: {p[1]}× · 5: {p[2]}×</small>
                        </div>
                      </div>
                    );
                  })}
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_wild" compact /></div>
                    <div className="kl-pay-txt"><b>Wild-Eyed Kyle</b><small>WILD on reels 2–4</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_rebuke" compact /></div>
                    <div className="kl-pay-txt"><b>The Rebuke</b><small>3+ triggers 8+ Free Spins</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_coin" v={5} compact /></div>
                    <div className="kl-pay-txt"><b>Upside-Down Kyle</b><small>6+ triggers Lamanite Hoard</small></div>
                  </div>
                </div>
                <button type="button" className="btn" onClick={() => setModal(null)}>Close</button>
              </>
            )}
            {(modal.kind === 'summary' || modal.kind === 'reality' || modal.kind === 'break') && (
              <>
                <h2 style={{ marginTop: 0 }}>
                  {modal.kind === 'break' ? 'Time for a quick break' : modal.kind === 'reality' ? 'Session check-in' : 'Session Summary'}
                </h2>
                {modal.data?.summary || modal.data?.spins !== undefined ? (() => {
                  const sum = modal.data.summary || modal.data;
                  return (
                    <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                      Spins: <strong>{sum.spins}</strong> · Wagered: <strong>{money(sum.wagered)}</strong> · Won: <strong>{money(sum.won)}</strong> · Net: <strong>{sum.net >= 0 ? '+' : ''}{money(sum.net)}</strong>
                    </p>
                  );
                })() : null}
                <button type="button" className="btn" onClick={() => setModal(null)}>Close</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
