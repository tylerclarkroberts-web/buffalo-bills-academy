import { celebrationTier, runCelebration, WinCelebration, TonightBanner, watchSlotsLeave } from './FunLayer.jsx';
// "Kyle the Lamanite" slot machine (play money only).
// Bespoke feature-heavy 5x3 / 243-ways machine with 5 themed features:
//   1. Wild-Eyed Kyle Charge (expanding wild reels + 1.5x)
//   2. "Rebuke!" Mystery Transform (Friberg hero transforms low relics to top Kyles)
//   3. Lamanite Hoard Pick Bonus (pick bracers, cimeters & slings for prizes + finale mult)
//   4. Upside-Down Kyle Hold & Spin (3 resetting respins + Mini/Minor/Major/Grand)
//   5. The Great Rebuke Free Spins (climbing mult up to 5x, mid-Kyle upgrades, retriggers)
// Zero scrolling at any viewport size; touch controls gated strictly on (pointer: coarse).
// Multi-step features resume cleanly after reload via server-stored pendingReplay.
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
const PAY_ORDER = [
  'kyle_shades', 'kyle_buzz', 'kyle_whitecap',
  'kyle_boat', 'kyle_bolo', 'kyle_prom',
  'cimeter', 'bracer', 'sling', 'bow',
];
const RELIC_DECK = ['bracer', 'cimeter', 'sling', 'cimeter', 'bracer', 'sling', 'bracer', 'sling', 'cimeter'];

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

const RIBBON = new Set(['charge', 'rebuke', 'pick', 'stash', 'free']);

/** Structured win-tier helper — kept clean so PR #637 celebration/recap hooks drop in directly. */
function winTierFor(x) {
  if (x >= 100) return { tier: 'epic', label: 'EPIC WIN' };
  if (x >= 50) return { tier: 'mega', label: 'MEGA WIN' };
  if (x >= 25) return { tier: 'huge', label: 'HUGE WIN' };
  if (x >= 10) return { tier: 'big', label: 'BIG WIN' };
  return { tier: x > 0 ? 'standard' : 'none', label: null };
}

export default function KyleLamanitePage() {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [bet, setBet] = useState(() => Number(localStorage.getItem('bba.kyleSlots.bet')) || 1);
  const [grid, setGrid] = useState(START);
  const [vals, setVals] = useState(Array(15).fill(null));
  const [spinning, setSpinning] = useState([]);
  const [chargedReels, setChargedReels] = useState([]);
  const [rebukeHero, setRebukeHero] = useState(null);
  const [hoardState, setHoardState] = useState(null);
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
  useEffect(() => { watchSlotsLeave(); }, []);
  const [celebration, setCelebration] = useState(null);
  const [tonight, setTonight] = useState(null);
  const [celebX, setCelebX] = useState(0);
  const [jp, setJp] = useState(null);
  const [hotPot, setHotPot] = useState(null);
  const [bonus, setBonus] = useState(null);
  const skip = useRef(false);
  const alive = useRef(true);
  const autoRef = useRef(null);
  const stageRef = useRef(null);
  const resumedId = useRef(null);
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
        if (d.pendingReplay && resumedId.current !== d.pendingReplay.id) {
          resumedId.current = d.pendingReplay.id;
          resumePendingReplay(d);
        }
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
      const c = Math.floor(Math.min((w - 48) / 5, (h - 74) / 3));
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
      if (e.code === 'Space' && !modal && !engTab && !hoardState && document.activeElement?.tagName !== 'BUTTON') {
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

  function saveReplayProgress(id, step, done = false) {
    if (!id) return;
    api('POST', '/slots/kyle-the-lamanite/ack', { id, step, done }).catch(() => {});
  }

  async function spinReels(finalGrid, finalVals, { feature = false } = {}) {
    setGlow(new Set());
    setTrig(new Set());
    setFx({});
    setChargedReels([]);
    setSpinning([0, 1, 2, 3, 4]);
    play(sfx.spin);
    const fast = skip.current || reduced || autoRef.current?.turbo;
    const baseMs = fast ? 55 : feature ? 210 : 270;
    let scatterCount = 0;
    for (let r = 0; r < 5; r++) {
      const wantAntic = !fast && !feature && r >= 2 && scatterCount >= 2;
      if (wantAntic) {
        setAnticipateReel(r);
        play(sfx.tease, r);
      }
      await wait(wantAntic ? 580 : baseMs + r * (fast ? 14 : 75));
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
      await wait(i < steps ? 40 : 0);
    }
    setShownWin(total);
  }

  /** Clean celebration presentation hook wired to FunLayer tiered celebrations. */
  async function presentWinCelebration({ total, x, feature, bet: spinBet }) {
    const { label } = winTierFor(x);
    setWin({ amount: total, label, feature });
    const tier = celebrationTier(x, total, spinBet || bet);
    if (tier) {
      setCelebX(x);
      await runCelebration({ tier, setCelebration, skipRef: skip, reduced, sound: (t) => sfx.celebrate(t) });
      setShownWin(total);
    } else if (total > 0) {
      await countUp(total);
    }
  }

  /** Interactive Lamanite Hoard Pick Bonus — reveals server-determined picks one by one. */
  function runHoardPick(hp, effectiveBet, replayId, startStep = 0) {
    const amt = (x) => Math.round(x * effectiveBet * 100) / 100;
    const isAuto = !!autoRef.current?.running;
    return new Promise((done) => {
      const picks = (hp.picks || []).filter((p) => !p.collect);
      const initialRevealed = {};
      let initialStep = Math.min(startStep, picks.length);
      for (let k = 0; k < initialStep; k++) {
        initialRevealed[k] = { type: 'prize', val: picks[k].prize, relic: RELIC_DECK[k % RELIC_DECK.length] };
      }

      const state = {
        picks,
        mult: hp.mult || 1,
        totalX: hp.x,
        bet: effectiveBet,
        revealed: initialRevealed,
        nextIdx: initialStep,
        finished: false,
        choose(slotIdx) {
          setHoardState((cur) => {
            if (!cur || cur.finished || cur.revealed[slotIdx]) return cur;
            const rev = { ...cur.revealed };
            if (cur.nextIdx < cur.picks.length) {
              const p = cur.picks[cur.nextIdx];
              rev[slotIdx] = { type: 'prize', val: p.prize, relic: RELIC_DECK[slotIdx] };
              const nextIdx = cur.nextIdx + 1;
              play(sfx.acorn);
              saveReplayProgress(replayId, nextIdx, false);
              return { ...cur, revealed: rev, nextIdx };
            }
            // Final click reveals COLLECT + finale multiplier
            rev[slotIdx] = { type: 'collect', mult: cur.mult, relic: RELIC_DECK[slotIdx] };
            play(sfx.win, cur.totalX);
            setTimeout(() => {
              setHoardState(null);
              done();
            }, reduced ? 200 : 1100);
            return { ...cur, revealed: rev, finished: true };
          });
        },
        revealAll() {
          setHoardState((cur) => {
            if (!cur || cur.finished) return cur;
            const rev = { ...cur.revealed };
            let idx = cur.nextIdx;
            for (let s = 0; s < 9; s++) {
              if (rev[s]) continue;
              if (idx < cur.picks.length) {
                rev[s] = { type: 'prize', val: cur.picks[idx].prize, relic: RELIC_DECK[s] };
                idx++;
              } else {
                rev[s] = { type: 'collect', mult: cur.mult, relic: RELIC_DECK[s] };
                break;
              }
            }
            play(sfx.win, cur.totalX);
            setTimeout(() => {
              setHoardState(null);
              done();
            }, reduced || isAuto ? 280 : 950);
            return { ...cur, revealed: rev, nextIdx: cur.picks.length, finished: true };
          });
        },
      };
      setHoardState(state);
      if (isAuto || skip.current) {
        setTimeout(() => state.revealAll(), 350);
      }
      void amt;
    });
  }

  async function resumePendingReplay(d) {
    const pr = d.pendingReplay;
    if (!pr) return;
    setBusy(true);
    skip.current = false;
    setBanner({ title: 'RESUMING FEATURE', sub: 'Your server-settled feature is picking up where you left off', kind: 'free', short: 'Resuming…' });
    await wait(700);
    setBanner(null);
    await replayResult(
      {
        bet: pr.bet,
        win: pr.win,
        x: pr.x,
        result: pr.result,
        feature: pr.feature,
        pendingReplay: pr,
        bankroll: d.bankroll,
        maxBet: d.maxBet,
        session: d.session,
        breakUntil: d.breakUntil,
        progressive: d.progressive,
      },
      pr.bet,
      { resume: true, startStep: pr.step || 0 },
    );
  }

  async function replayResult(r, effectiveBet, { resume = false, startStep = 0 } = {}) {
    const res = r.result;
    const hit = r.progressiveWin;
    const pots = r.progressive;
    const replayId = r.pendingReplay?.id || null;
    const amt = (x) => Math.round(x * effectiveBet * 100) / 100;
    let running = 0;
    setHotPot(null);
    setSecretHit(null);
    setWin(null);
    setShownWin(null);
    setChargedReels([]);
    setRebukeHero(null);
    setHoardState(null);
    try {
      if (!resume) {
        await spinReels(res.grid, res.vals);
        if (res.baseX > 0) {
          running += res.baseX;
          setGlow(winCells(res.grid, res.wins));
          setWin({ amount: amt(running) });
          play(sfx.win, res.baseX);
          await wait(550);
        }
      } else {
        setGrid(res.grid);
        setVals(res.vals || Array(15).fill(null));
      }

      // Feature 1: Wild-Eyed Kyle Charge (Expanding Wild Reels + 1.5x)
      if (!resume && res.wildCharge) {
        const wc = res.wildCharge;
        setBanner({
          title: 'WILD-EYED KYLE CHARGE!',
          sub: `${wc.reels.length === 2 ? '2 Reels' : 'Reel ' + (wc.reels[0] + 1)} burst into Stacked Wilds · ${wc.mult}× Win!`,
          kind: 'charge',
          short: `Wild Charge ${wc.mult}×!`,
        });
        setChargedReels(wc.reels);
        setWave(true);
        play(sfx.toot);
        const wFx = {};
        for (const reelIdx of wc.reels) {
          for (let k = 0; k < 3; k++) wFx[reelIdx * 3 + k] = 'reveal wild-expand';
        }
        setGrid(wc.grid);
        setFx(wFx);
        await wait(680);
        setWave(false);
        setGlow(winCells(wc.grid, wc.wins));
        running += wc.x;
        setWin({ amount: amt(running) });
        if (wc.x > 0) play(sfx.win, wc.x);
        await wait(1100);
        setBanner(null);
        setChargedReels([]);
        setFx({});
      }

      // Feature 2: "Rebuke!" Mystery Transform (Friberg Hero transforms low relics)
      if (!resume && res.rebukeMystery) {
        const rm = res.rebukeMystery;
        const targetName = KYLE_NAMES[rm.target] || 'Top Kyle';
        setBanner({
          title: 'REBUKE!',
          sub: `Hero transforms ${rm.cells.length} relics into ${targetName}!`,
          kind: 'rebuke',
          short: `Rebuke → ${targetName}!`,
        });
        setRebukeHero({ count: rm.cells.length, target: rm.target, targetName });
        play(sfx.drop);
        const markFx = {};
        for (const c of rm.cells) markFx[c] = 'broken';
        setFx(markFx);
        await wait(650);
        setWave(true);
        play(sfx.level);
        const revFx = {};
        for (const c of rm.cells) revFx[c] = 'reveal';
        setGrid(rm.grid);
        setFx(revFx);
        await wait(520);
        setWave(false);
        setRebukeHero(null);
        setGlow(winCells(rm.grid, rm.wins));
        running += rm.x;
        setWin({ amount: amt(running) });
        if (rm.x > 0) play(sfx.win, rm.x);
        await wait(1050);
        setBanner(null);
        setFx({});
      }

      // Feature 3: Lamanite Hoard Pick Bonus
      if (res.hoardPick) {
        const hp = res.hoardPick;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_coin') trigCells.add(i); });
        setTrig(trigCells);
        setBanner({
          title: 'LAMANITE HOARD PICK!',
          sub: 'Pick bracers, cimeters & slings to reveal prizes + finale multiplier',
          kind: 'pick',
          short: 'Pick Bonus!',
        });
        play(sfx.trigger);
        await wait(850);
        setTrig(new Set());
        await runHoardPick(hp, effectiveBet, replayId, resume ? startStep : 0);
        running += hp.x;
        setWin({ amount: amt(running) });
        setBanner(null);
      }

      // Feature 4: Upside-Down Kyle Hold & Spin
      if (res.holdSpin) {
        const hs = res.holdSpin;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_coin') trigCells.add(i); });
        setTrig(trigCells);
        setBanner({
          title: 'UPSIDE-DOWN KYLE HOLD & SPIN!',
          sub: '3 respins · Coins stick & reset · Fill all 15 for GRAND 1000×',
          kind: 'stash',
          short: 'Hold & Spin!',
        });
        play(sfx.trigger);
        await wait(950);
        setTrig(new Set());
        let curGrid = res.grid.map((s, i) => (hs.start[i] !== null ? 'kyle_coin' : s));
        let curVals = [...hs.start];
        const heldFx = {};
        curVals.forEach((val, i) => { if (val !== null) heldFx[i] = 'held'; });

        const fromStep = resume ? Math.min(startStep, hs.steps.length) : 0;
        for (let idx = 0; idx < fromStep; idx++) {
          for (const a of hs.steps[idx].add) {
            curGrid[a.cell] = 'kyle_coin';
            curVals[a.cell] = a.v;
            heldFx[a.cell] = 'held';
          }
        }
        setGrid(curGrid);
        setVals(curVals);
        setFx({ ...heldFx });
        setHud({ kind: 'stash', left: fromStep > 0 ? hs.steps[fromStep - 1].left : 3, count: curVals.filter((x) => x !== null).length });

        for (let idx = fromStep; idx < hs.steps.length; idx++) {
          const step = hs.steps[idx];
          setSpinning([0, 1, 2, 3, 4]);
          play(sfx.spin);
          await wait(300);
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
          saveReplayProgress(replayId, idx + 1, false);
          await wait(step.add.length ? 520 : 300);
        }
        running += hs.x;
        setWin({ amount: amt(running) });
        if (hs.full) {
          setBanner({ title: 'FULL BOARD · GRAND 1000×!', sub: money(amt(hs.x)), kind: 'big' });
          play(sfx.big);
          await wait(1500);
        }
        setBanner(null);
        setHud(null);
        setFx({});
      }

      // Feature 5: The Great Rebuke Free Spins (climbing multiplier + upgrades + retriggers)
      if (res.freeSpins) {
        const fs = res.freeSpins;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_rebuke') trigCells.add(i); });
        setTrig(trigCells);
        setBanner({
          title: 'THE GREAT REBUKE FREE SPINS!',
          sub: `${fs.initial} free spins · Climbing multiplier up to 5× + Mid-Kyle upgrades`,
          kind: 'free',
          short: `${fs.initial} Free Spins!`,
        });
        play(sfx.trigger);
        await wait(1050);
        setBanner(null);
        setTrig(new Set());

        const fromStep = resume ? Math.min(startStep, fs.spins.length) : 0;
        let tot = 0;
        for (let idx = 0; idx < fromStep; idx++) tot += fs.spins[idx].x;

        for (let idx = fromStep; idx < fs.spins.length; idx++) {
          const s = fs.spins[idx];
          const upLabel = s.upgradeLevel >= 2 ? 'Boat & Buzz → Shades' : s.upgradeLevel === 1 ? 'Boat → Shades' : 'Climbing Mult';
          setHud({ kind: 'free', left: s.left + 1, mult: s.mult, upLabel, total: tot });
          await spinReels(s.shown, Array(15).fill(null), { feature: true });
          tot = Math.round((tot + s.x) * 100) / 100;
          setGlow(winCells(s.shown, s.wins));
          if (s.x > 0) play(sfx.win, s.x);
          setHud({ kind: 'free', left: s.left, mult: s.mult, upLabel, total: tot });
          saveReplayProgress(replayId, idx + 1, false);
          if (s.retrigger > 0) {
            setWave(true);
            play(sfx.level);
            setBanner({
              title: `RETRIGGER · +${s.retrigger} FREE SPINS!`,
              sub: `Multiplier climbs to ${s.mult}×`,
              kind: 'free',
              short: `+${s.retrigger} Spins!`,
            });
            await wait(950);
            setWave(false);
            setBanner(null);
          } else {
            await wait(s.x > 0 ? 680 : 380);
          }
        }
        running += fs.x;
        setWin({ amount: amt(running) });
        await wait(400);
      }

      if (replayId) saveReplayProgress(replayId, 0, true);

      await presentWinCelebration({ total: r.win, x: r.x, feature: r.feature, bet: effectiveBet });

      if (r.secretSymbol) {
        setSecretHit({ ...r.secretSymbol, cell: 7 });
        play(sfx.secret);
        setBanner({ title: `✦ ${r.secretSymbol.name.toUpperCase()}!`, sub: `Ultra-rare secret symbol · +${money(r.secretSymbol.prize)}`, kind: 'big' });
        await wait(1600);
        setBanner(null);
      }
      if (hit) {
        skip.current = false;
        sfx.jackpotTrigger();
        setBanner({ title: 'PROGRESSIVE BONUS!', sub: 'Match 3 to win a pot', kind: 'big' });
        await wait(1350);
        setBanner(null);
        await new Promise((done) => setBonus({ ...hit, bankroll: r.bankroll, pots, done }));
        setBonus(null);
        setJp(r.progressive);
    setTonight(r.tonight || null);
        setHotPot(hit.tier);
      }
    } finally {
      skip.current = false;
      setBusy(false);
      setCelebration(null);
      setWave(false);
      setHud(null);
      setChargedReels([]);
      setRebukeHero(null);
      setHoardState(null);
      setTrig(new Set());
      setShownWin(null);
      setAnticipateReel(-1);
      setCash(r.bankroll);
      if (r.tonight) setTonight(r.tonight);
      setV((x) => (x ? {
        ...x,
        bankroll: r.bankroll,
        maxBet: r.maxBet,
        session: r.session,
        breakUntil: r.breakUntil,
        pendingReplay: null,
        engagement: r.engagement
          ? {
              ...x.engagement,
              daily: r.engagement.daily || x.engagement?.daily,
              equippedTitle: r.engagement.equippedTitle ?? x.engagement?.equippedTitle,
            }
          : x.engagement,
      } : x));
      if (r.engagement?.newTitles?.length) {
        const nt = r.engagement.newTitles[0];
        showToast(`${nt.badge} Title Unlocked: ${nt.title}!`);
      } else if (r.engagement?.newFinds?.length) {
        showToast(`✦ New Collection Find: ${r.engagement.newFinds[0].name}`);
      }
      setWin({
        amount: Math.round((r.win + (hit?.amount || 0) + (r.secretSymbol?.prize || 0)) * 100) / 100,
        label: r.secretSymbol ? 'SECRET FIND' : winTierFor(r.x).label,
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
    blocked: !!modal || !!engTab || !!hoardState,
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
              <span className="kl-sub">243 Ways · 5 Features · $1–$100</span>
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
            <span>Wild Charge · Rebuke! · Hoard Pick · Hold &amp; Spin · Great Rebuke Spins</span>
          </div>
          <div className="kl-marquee-art">
            <img src={KYLE_ASSETS.hero} alt="Kyle the Lamanite — Hero Artwork" className="kl-marquee-img" draggable={false} />
          </div>
          <span className="kl-marquee-pill">5 FEATURES</span>
        </div>

        <PotBar theme="squatch" jp={jp} hot={hotPot} />
        <TonightBanner tonight={tonight} theme="squatch" />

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
              className={`kl-machine ${hud?.kind === 'free' ? 'free' : ''} ${chargedReels.length ? 'charged' : ''}`}
              style={{ '--cell': `${cell}px`, visibility: cell ? 'visible' : 'hidden' }}
              data-test="slots-machine"
            >
              {[0, 1, 2, 3, 4].map((r) => (
                <div
                  key={r}
                  className={`kl-reel ${spinning.includes(r) ? 'spin' : ''} ${anticipateReel === r ? 'anticipate' : ''} ${chargedReels.includes(r) ? 'charged' : ''}`}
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
              {rebukeHero && (
                <div className="kl-rebuke-hero" data-test="kyle-rebuke-hero">
                  <img src={KYLE_ASSETS.hero} alt="Rebuke!" className="kl-rebuke-hero-img" draggable={false} />
                  <div className="kl-rebuke-hero-cap">
                    <b>REBUKE!</b>
                    <span>{rebukeHero.count} relics → {rebukeHero.targetName}</span>
                  </div>
                </div>
              )}
              {hoardState && (
                <div className="kl-hoard-overlay" data-test="kyle-hoard-pick">
                  <div className="kl-hoard-head">
                    <b>LAMANITE HOARD</b>
                    <span>Pick relics until COLLECT{hoardState.mult > 1 ? ` · Finale ${hoardState.mult}×` : ''}</span>
                    <button type="button" className="btn ghost small" onClick={() => hoardState.revealAll()} data-test="hoard-reveal-all">
                      Reveal All
                    </button>
                  </div>
                  <div className="kl-hoard-grid">
                    {RELIC_DECK.map((relic, idx) => {
                      const rev = hoardState.revealed[idx];
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`kl-hoard-tile ${rev ? `is-rev is-${rev.type}` : ''}`}
                          onClick={() => hoardState.choose(idx)}
                          disabled={!!rev || hoardState.finished}
                          data-test={`hoard-tile-${idx}`}
                        >
                          {rev ? (
                            rev.type === 'prize'
                              ? <><b className="num">+{rev.val}×</b><small>{money(Math.round(rev.val * hoardState.bet * 100) / 100)}</small></>
                              : <><b>COLLECT</b><small>{rev.mult > 1 ? `${rev.mult}× FINALE!` : 'TOTAL WON'}</small></>
                          ) : (
                            <KyleSym s={relic} compact />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <WinCelebration celebration={celebration} amount={win?.amount ?? 0} x={celebX} theme="squatch" onSkip={() => { skip.current = true; }} />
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
                  ? <><span>Respins: {hud.left}</span><span>Coins: {hud.count}/15</span><span>Full Board = GRAND 1000×</span></>
                  : <><span>Free Spins: {hud.left}</span><span>Mult: {hud.mult}×</span><span>{hud.upLabel}</span><span>Total: {Math.round(hud.total * 10) / 10}×</span></>}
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
            disabled={(!busy && (auto.locked || onBreak || !v.maxBet)) || !!hoardState}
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
                <h2 style={{ marginTop: 0 }}>Kyle the Lamanite — Paytable &amp; Features</h2>
                <p style={{ fontSize: 12.5, opacity: 0.88, margin: '4px 0 8px', lineHeight: 1.45 }}>
                  <strong>243 ways</strong> left to right · <strong>{v.rtp || '~96.6%'} RTP</strong> (incl. shared progressives) · <strong>Max win 2,500×</strong>.
                  <br />• <strong>Wild-Eyed Kyle Charge:</strong> 1–2 middle reels expand into full stacked Wilds with a <strong>1.5×</strong> multiplier.
                  <br />• <strong>&ldquo;Rebuke!&rdquo; Mystery Transform:</strong> The hero painting transforms 4–6 low relics into a matching Top-Pay Kyle.
                  <br />• <strong>Lamanite Hoard Pick Bonus:</strong> 5 Upside-Down Kyle coins trigger a relic pick game with a finale multiplier.
                  <br />• <strong>Upside-Down Kyle Hold &amp; Spin:</strong> 6+ coins stick for 3 resetting respins with MINI (20×), MINOR (50×), MAJOR (200×) &amp; GRAND (1000×) full board.
                  <br />• <strong>The Great Rebuke Free Spins:</strong> 3+ Friberg scatters award 7+ free spins with a climbing multiplier (up to 5×), mid-Kyle upgrades &amp; retriggers.
                </p>
                <div className="kl-pays-grid">
                  {PAY_ORDER.map((sym) => {
                    const p = v.paytable?.[sym] || [0, 0, 0];
                    return (
                      <div key={sym} className="kl-pay-row">
                        <div className="kl-pay-ico"><KyleSym s={sym} compact /></div>
                        <div className="kl-pay-txt">
                          <b>{KYLE_NAMES[sym] || sym}</b>
                          <small>3: {p[0]}× · 4: {p[1]}× · 5: {p[2]}×</small>
                        </div>
                      </div>
                    );
                  })}
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_wild" compact /></div>
                    <div className="kl-pay-txt"><b>Wild-Eyed Kyle</b><small>WILD + Expanding Charge (1.5×)</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_rebuke" compact /></div>
                    <div className="kl-pay-txt"><b>The Rebuke</b><small>3+ triggers 7+ Free Spins</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_coin" v={5} compact /></div>
                    <div className="kl-pay-txt"><b>Upside-Down Kyle</b><small>5 = Pick · 6+ = Hold &amp; Spin</small></div>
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
