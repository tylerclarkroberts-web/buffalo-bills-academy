// "Kyle the Lamanite" V2 slot machine (play money only).
// 100% real-photo Kyle symbols (zero cartoon icons), dopamine-rich anticipation & coin showers,
// 5 extra-fun features (Sticky Wild Free Spins, Hold & Spin, Hoard Pick w/ Collect-All Rebuke,
// Wild Charge 2x, Rebuke Mystery), Vegas $500 Buy Feature (idempotent + atomic), and #637 FunLayer.
// Zero scrolling at any viewport size; touch controls gated strictly on (pointer: coarse).
import React, { useEffect, useRef, useState } from 'react';
import { api, useSession, refreshSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { useMedia } from '../ui.jsx';
import { KyleSym, KYLE_ASSETS, KYLE_NAMES, RebukeWave, KyleCoinShower, kylePhotoSrc } from './kyleArt.jsx';
import { sfx, isMuted, setMuted, unlockSfx } from './sfx.js';
import { useAutoSpin, AutoSpinBar } from './AutoSpin.jsx';
import { markSlotRequest } from './autoSpin.js';
import { PotBar, PickEm, useJackpotPoll } from './Progressive.jsx';
import { DailySpinPill, EngagementModal, FindToast, SecretOverlay } from './Engagement.jsx';
import { WinCelebration, TonightBanner, celebrationTier, runCelebration, fmtX, watchSlotsLeave } from './FunLayer.jsx';
import './kyleLamanite.css';

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const FILL = [
  'kyle_grin', 'kyle_prom', 'kyle_bolo', 'kyle_boat',
  'kyle_podium', 'kyle_whitecap', 'kyle_buzz',
  'kyle_summit', 'kyle_jerry', 'kyle_shades',
  'kyle_wild', 'kyle_coin', 'kyle_rebuke',
];
const rand = () => FILL[Math.floor(Math.random() * FILL.length)];

const START = [
  'kyle_summit', 'kyle_boat', 'kyle_grin',
  'kyle_podium', 'kyle_wild', 'kyle_bolo',
  'kyle_jerry', 'kyle_shades', 'kyle_prom',
  'kyle_whitecap', 'kyle_rebuke', 'kyle_buzz',
  'kyle_coin', 'kyle_summit', 'kyle_podium',
];

const PAY_ORDER = [
  'kyle_shades', 'kyle_jerry', 'kyle_summit',
  'kyle_buzz', 'kyle_whitecap', 'kyle_podium',
  'kyle_boat', 'kyle_bolo', 'kyle_prom', 'kyle_grin',
];

const HOARD_PORTRAITS = [
  'kyle_shades', 'kyle_jerry', 'kyle_summit',
  'kyle_buzz', 'kyle_whitecap', 'kyle_podium',
  'kyle_boat', 'kyle_bolo', 'kyle_grin',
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

const RIBBON = new Set(['charge', 'rebuke', 'pick', 'stash', 'free']);
const BUY_COST = 500;

function makeRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `kyle-buy-${crypto.randomUUID()}`;
  }
  return `kyle-buy-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
  const [stickyCells, setStickyCells] = useState(new Set());
  const [featureSplash, setFeatureSplash] = useState(null);
  const [rebukeHero, setRebukeHero] = useState(null);
  const [hoardState, setHoardState] = useState(null);
  const [anticipateReel, setAnticipateReel] = useState(-1);
  const [shake, setShake] = useState(false);
  const [flash, setFlash] = useState(false);
  const [shower, setShower] = useState(false);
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
  const [buyOpen, setBuyOpen] = useState(false);
  const [buyPending, setBuyPending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  useEffect(() => { watchSlotsLeave(); }, []);
  const [jp, setJp] = useState(null);
  const [hotPot, setHotPot] = useState(null);
  const [bonus, setBonus] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [celMeta, setCelMeta] = useState({ amount: 0, x: 0 });
  const [tonight, setTonight] = useState(null);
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
        if (d.tonight) setTonight(d.tonight);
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
      const c = Math.floor(Math.min((w - 44) / 5, (h - 76) / 3));
      setCell(Math.max(40, Math.min(112, c)));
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
      if (e.code === 'Space' && !modal && !engTab && !hoardState && !buyOpen && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (busy || celebration) skip.current = true;
        else doSpin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const wait = (ms) => new Promise((res) => {
    if (skip.current || reduced) return res();
    const step = 36;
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

  function triggerJuice({ doShake = false, doFlash = false, doShower = false, ms = 620 } = {}) {
    if (reduced) return;
    if (doShake) {
      setShake(true);
      setTimeout(() => alive.current && setShake(false), 420);
    }
    if (doFlash) {
      setFlash(true);
      setTimeout(() => alive.current && setFlash(false), 320);
    }
    if (doShower) {
      setShower(true);
      setTimeout(() => alive.current && setShower(false), Math.max(ms, 1300));
    }
  }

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

  async function spinReels(finalGrid, finalVals, { feature = false, sticky = null } = {}) {
    setGlow(new Set());
    setTrig(new Set());
    setFx({});
    setChargedReels([]);
    setSpinning([0, 1, 2, 3, 4]);
    play(sfx.spin);
    const fast = skip.current || reduced || autoRef.current?.turbo;
    const baseMs = fast ? 52 : feature ? 190 : 250;
    let scatterCount = 0;
    let coinCount = 0;

    for (let r = 0; r < 5; r++) {
      const wantAntic = !fast && !feature && r >= 2 && (scatterCount >= 2 || coinCount >= 3);
      if (wantAntic) {
        setAnticipateReel(r);
        play(sfx.tease, r);
      }
      await wait(wantAntic ? 680 : baseMs + r * (fast ? 14 : 72));
      setAnticipateReel(-1);
      setGrid((prev) => {
        const next = [...prev];
        for (let k = 0; k < 3; k++) {
          const idx = r * 3 + k;
          next[idx] = sticky?.has(idx) ? 'kyle_wild' : finalGrid[idx];
        }
        return next;
      });
      setVals((prev) => {
        const next = [...prev];
        for (let k = 0; k < 3; k++) next[r * 3 + k] = finalVals[r * 3 + k];
        return next;
      });
      setSpinning((prev) => prev.filter((x) => x !== r));
      let hasScat = false;
      let hasCoin = false;
      for (let k = 0; k < 3; k++) {
        const s = finalGrid[r * 3 + k];
        if (s === 'kyle_rebuke') { scatterCount++; hasScat = true; }
        if (s === 'kyle_coin') { coinCount++; hasCoin = true; }
      }
      play(hasScat ? sfx.trigger : hasCoin ? sfx.acorn : sfx.stop, r);
    }
  }

  async function countUp(total) {
    if (skip.current || reduced) { setShownWin(total); return; }
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      if (skip.current) break;
      const eased = 1 - (1 - i / steps) ** 2;
      setShownWin(Math.round(total * eased * 100) / 100);
      if (i % 2 === 0) play(sfx.tick, i);
      await wait(i < steps ? 36 : 0);
    }
    setShownWin(total);
  }

  /** Reuse & extend #637 FunLayer celebrations + Kyle photo coin shower + screen shake. */
  async function presentWinCelebration({ total, x, betRef }) {
    if (total > 0) await countUp(total);
    const tier = celebrationTier(x, total, betRef);
    if (tier) {
      if (tier === 'big' || tier === 'huge') {
        triggerJuice({ doShake: true, doFlash: true, doShower: true, ms: tier === 'huge' ? 2400 : 1600 });
      }
      setCelMeta({ amount: total, x });
      await runCelebration({
        tier,
        setCelebration,
        skipRef: skip,
        turbo: !!autoRef.current?.turbo,
        reduced,
        sound: (t) => play(t === 'huge' || t === 'big' ? sfx.big : sfx.win, x),
      });
    }
  }

  /** Interactive Lamanite Hoard Pick Bonus — 100% real Kyle photo tiles + "REBUKE! COLLECT ALL"! */
  function runHoardPick(hp, effectiveBet, replayId, startStep = 0) {
    const isAuto = !!autoRef.current?.running;
    return new Promise((done) => {
      const prizePicks = (hp.picks || []).filter((p) => !p.collect);
      const collectEntry = (hp.picks || []).find((p) => p.collect) || { mult: hp.mult || 1, collectAll: false, prize: 0 };
      const initialRevealed = {};
      const initialStep = Math.min(startStep, prizePicks.length);
      for (let k = 0; k < initialStep; k++) {
        initialRevealed[k] = { type: 'prize', val: prizePicks[k].prize, photo: HOARD_PORTRAITS[k % 9] };
      }

      const finishBoard = (rev, cur) => {
        if (collectEntry.collectAll) {
          // Sweep every remaining tile on the board with a coin shower & shake!
          let boardIdx = prizePicks.length;
          for (let s = 0; s < 9; s++) {
            if (rev[s]) continue;
            const val = hp.board?.[boardIdx] ?? 1;
            boardIdx++;
            rev[s] = { type: 'swept', val, photo: HOARD_PORTRAITS[s] };
          }
          triggerJuice({ doShake: true, doFlash: true, doShower: true, ms: 1600 });
          play(sfx.big);
        } else {
          play(sfx.win, cur.totalX);
        }
        setTimeout(() => {
          setHoardState(null);
          done();
        }, reduced || isAuto ? 320 : collectEntry.collectAll ? 1450 : 1050);
      };

      const state = {
        picks: prizePicks,
        collectEntry,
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
              rev[slotIdx] = { type: 'prize', val: p.prize, photo: HOARD_PORTRAITS[slotIdx] };
              const nextIdx = cur.nextIdx + 1;
              play(sfx.acorn);
              saveReplayProgress(replayId, nextIdx, false);
              return { ...cur, revealed: rev, nextIdx };
            }
            rev[slotIdx] = {
              type: collectEntry.collectAll ? 'collectAll' : 'collect',
              mult: cur.mult,
              swept: collectEntry.prize || 0,
            };
            finishBoard(rev, cur);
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
                rev[s] = { type: 'prize', val: cur.picks[idx].prize, photo: HOARD_PORTRAITS[s] };
                idx++;
              } else {
                rev[s] = {
                  type: collectEntry.collectAll ? 'collectAll' : 'collect',
                  mult: cur.mult,
                  swept: collectEntry.prize || 0,
                };
                break;
              }
            }
            finishBoard(rev, cur);
            return { ...cur, revealed: rev, nextIdx: cur.picks.length, finished: true };
          });
        },
      };
      setHoardState(state);
      if (isAuto || skip.current) {
        setTimeout(() => state.revealAll(), 320);
      }
    });
  }

  async function showIntroSplash({ kicker, title, sub }) {
    if (skip.current || reduced || autoRef.current?.turbo) return;
    setFeatureSplash({ kicker, title, sub });
    play(sfx.trigger);
    await wait(900);
    setFeatureSplash(null);
  }

  async function resumePendingReplay(d) {
    const pr = d.pendingReplay;
    if (!pr) return;
    setBusy(true);
    skip.current = false;
    setBanner({
      title: pr.isBuy ? 'RESUMING BUY FEATURE' : 'RESUMING FEATURE',
      sub: 'Your server-settled feature is picking up where you left off',
      kind: 'free',
      short: 'Resuming…',
    });
    await wait(650);
    setBanner(null);
    await replayResult(
      {
        bet: pr.bet,
        cost: pr.cost ?? pr.bet,
        isBuy: !!pr.isBuy,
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
        tonight: d.tonight,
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
    setStickyCells(new Set());
    setFeatureSplash(null);
    setRebukeHero(null);
    setHoardState(null);

    try {
      if (!resume) {
        await spinReels(res.grid, res.vals);
        if (res.baseX > 0) {
          running += res.baseX;
          setGlow(winCells(res.grid, res.wins));
          setWin({ amount: amt(running), x: running });
          play(sfx.win, res.baseX);
          await wait(480);
        } else if (res.nearMiss && !res.wildCharge && !res.rebukeMystery && !res.hoardPick && !res.holdSpin && !res.freeSpins) {
          // Near-miss dopamine tease!
          const teaseSet = new Set();
          const targetSym = res.nearMiss === 'scatter' ? 'kyle_rebuke' : 'kyle_coin';
          res.grid.forEach((s, i) => { if (s === targetSym) teaseSet.add(i); });
          setTrig(teaseSet);
          play(sfx.tease, 4);
          await wait(420);
          setTrig(new Set());
        }
      } else {
        setGrid(res.grid);
        setVals(res.vals || Array(15).fill(null));
      }

      // Feature 1: Wild-Eyed Kyle Charge (2x Expanding Wild Reels)
      if (!resume && res.wildCharge) {
        const wc = res.wildCharge;
        setBanner({
          title: 'WILD-EYED KYLE CHARGE!',
          sub: `${wc.reels.length === 2 ? '2 Reels' : 'Reel ' + (wc.reels[0] + 1)} slam into Stacked Wilds · ${wc.mult}×!`,
          kind: 'charge',
          short: `Wild Charge ${wc.mult}×!`,
        });
        triggerJuice({ doShake: true, doFlash: true });
        setChargedReels(wc.reels);
        setWave(true);
        play(sfx.toot);
        const wFx = {};
        for (const reelIdx of wc.reels) {
          for (let k = 0; k < 3; k++) wFx[reelIdx * 3 + k] = 'reveal wild-expand';
        }
        setGrid(wc.grid);
        setFx(wFx);
        await wait(620);
        setWave(false);
        setGlow(winCells(wc.grid, wc.wins));
        running += wc.x;
        setWin({ amount: amt(running), x: running });
        if (wc.x > 0) play(sfx.win, wc.x);
        await wait(1000);
        setBanner(null);
        setChargedReels([]);
        setFx({});
      }

      // Feature 2: "Rebuke!" Mystery Transform (Friberg Hero transforms low Kyles into Top Kyle)
      if (!resume && res.rebukeMystery) {
        const rm = res.rebukeMystery;
        const targetName = KYLE_NAMES[rm.target] || 'Top Kyle';
        setBanner({
          title: 'REBUKE!',
          sub: `Hero transforms ${rm.cells.length} Kyles into ${targetName}!`,
          kind: 'rebuke',
          short: `Rebuke → ${targetName}!`,
        });
        triggerJuice({ doShake: true, doFlash: true });
        setRebukeHero({ count: rm.cells.length, target: rm.target, targetName });
        play(sfx.drop);
        const markFx = {};
        for (const c of rm.cells) markFx[c] = 'broken';
        setFx(markFx);
        await wait(640);
        setWave(true);
        play(sfx.level);
        const revFx = {};
        for (const c of rm.cells) revFx[c] = 'reveal';
        setGrid(rm.grid);
        setFx(revFx);
        await wait(500);
        setWave(false);
        setRebukeHero(null);
        setGlow(winCells(rm.grid, rm.wins));
        running += rm.x;
        setWin({ amount: amt(running), x: running });
        if (rm.x > 0) play(sfx.win, rm.x);
        await wait(950);
        setBanner(null);
        setFx({});
      }

      // Feature 3: Lamanite Hoard Pick Bonus (9 Kyle Photo Tiles + "REBUKE! COLLECT ALL")
      if (res.hoardPick) {
        const hp = res.hoardPick;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_coin') trigCells.add(i); });
        setTrig(trigCells);
        if (!resume) {
          await showIntroSplash({
            kicker: 'PICK BONUS',
            title: 'LAMANITE HOARD',
            sub: 'Pick Kyle tiles for prizes · Watch for REBUKE! COLLECT ALL',
          });
        }
        setBanner({
          title: 'LAMANITE HOARD PICK!',
          sub: 'Pick Kyle photo tiles · Find REBUKE! COLLECT ALL to sweep the board',
          kind: 'pick',
          short: 'Pick Bonus!',
        });
        setTrig(new Set());
        await runHoardPick(hp, effectiveBet, replayId, resume ? startStep : 0);
        running += hp.x;
        setWin({ amount: amt(running), x: running });
        setBanner(null);
      }

      // Feature 4: Upside-Down Kyle Hold & Spin
      if (res.holdSpin) {
        const hs = res.holdSpin;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_coin') trigCells.add(i); });
        setTrig(trigCells);
        if (!resume) {
          await showIntroSplash({
            kicker: 'HOLD & SPIN',
            title: 'UPSIDE-DOWN KYLE HOARD',
            sub: '3 resetting respins · Fill all 15 photo coins for GRAND 1000×',
          });
        }
        setBanner({
          title: 'UPSIDE-DOWN KYLE HOLD & SPIN!',
          sub: '3 respins · Photo coins stick & reset · Full board = GRAND 1000×',
          kind: 'stash',
          short: 'Hold & Spin!',
        });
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
          const prevLeft = idx > 0 ? hs.steps[idx - 1].left : 3;
          setSpinning([0, 1, 2, 3, 4]);
          play(prevLeft === 1 ? sfx.tease : sfx.spin, 3);
          await wait(prevLeft === 1 ? 440 : 280);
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
          if (step.add.length) {
            play(sfx.acorn);
            if (step.add.some((a) => typeof a.v === 'string')) triggerJuice({ doShake: true, doFlash: true });
          }
          setHud({ kind: 'stash', left: step.left, count: curVals.filter((x) => x !== null).length });
          saveReplayProgress(replayId, idx + 1, false);
          await wait(step.add.length ? 480 : 260);
        }
        running += hs.x;
        setWin({ amount: amt(running), x: running });
        if (hs.full) {
          triggerJuice({ doShake: true, doFlash: true, doShower: true, ms: 2200 });
          setBanner({ title: 'FULL BOARD · GRAND 1000×!', sub: money(amt(hs.x)), kind: 'big' });
          play(sfx.big);
          await wait(1600);
        }
        setBanner(null);
        setHud(null);
        setFx({});
      }

      // Feature 5: The Great Rebuke Free Spins (STICKY Wild-Eyed Wilds + Climbing Mult + Retriggers!)
      if (res.freeSpins) {
        const fs = res.freeSpins;
        const trigCells = new Set();
        res.grid.forEach((s, i) => { if (s === 'kyle_rebuke') trigCells.add(i); });
        setTrig(trigCells);
        if (!resume) {
          await showIntroSplash({
            kicker: fs.isBuy ? 'VEGAS BUY FEATURE · $500' : 'FREE SPINS',
            title: 'THE GREAT REBUKE',
            sub: `${fs.initial} Free Spins · Sticky Wild-Eyed Wilds + Climbing Multiplier up to 4×!`,
          });
        }
        setTrig(new Set());

        const fromStep = resume ? Math.min(startStep, fs.spins.length) : 0;
        let tot = 0;
        let curSticky = new Set();
        for (let idx = 0; idx < fromStep; idx++) {
          tot += fs.spins[idx].x;
          curSticky = new Set(fs.spins[idx].sticky || []);
        }
        setStickyCells(curSticky);

        for (let idx = fromStep; idx < fs.spins.length; idx++) {
          const s = fs.spins[idx];
          const upLabel = s.upgradeLevel >= 2 ? 'Podium & Schemin → Shades' : s.upgradeLevel === 1 ? 'Podium → Shades' : `Sticky Wilds: ${curSticky.size}`;
          setHud({ kind: 'free', left: s.left + 1, mult: s.mult, upLabel, total: tot, isBuy: !!fs.isBuy });
          await spinReels(s.shown, Array(15).fill(null), { feature: true, sticky: curSticky });
          const nextSticky = new Set(s.sticky || []);
          setStickyCells(nextSticky);
          if (s.newSticky?.length) {
            triggerJuice({ doFlash: true });
            play(sfx.level);
          }
          curSticky = nextSticky;
          tot = Math.round((tot + s.x) * 100) / 100;
          setGlow(winCells(s.shown, s.wins));
          if (s.x > 0) play(sfx.win, s.x);
          setHud({ kind: 'free', left: s.left, mult: s.mult, upLabel, total: tot, isBuy: !!fs.isBuy });
          saveReplayProgress(replayId, idx + 1, false);
          if (s.retrigger > 0) {
            setWave(true);
            triggerJuice({ doShake: true, doFlash: true });
            play(sfx.level);
            setBanner({
              title: `RETRIGGER · +${s.retrigger} FREE SPINS!`,
              sub: `Multiplier climbs to ${s.mult}× · Sticky Wilds stay locked!`,
              kind: 'free',
              short: `+${s.retrigger} Spins!`,
            });
            await wait(900);
            setWave(false);
            setBanner(null);
          } else {
            await wait(s.x > 0 ? 580 : 320);
          }
        }
        running += fs.x;
        setWin({ amount: amt(running), x: running });
        if (fs.x >= 10) triggerJuice({ doShower: true, ms: 1500 });
        await wait(380);
      }

      if (replayId) saveReplayProgress(replayId, 0, true);

      // Show #637 FunLayer tiered celebration (skippable, turbo-aware)
      await presentWinCelebration({ total: r.win, x: r.x, betRef: effectiveBet });

      if (r.secretSymbol) {
        setSecretHit({ ...r.secretSymbol, cell: 7 });
        play(sfx.secret);
        setBanner({ title: `✦ ${r.secretSymbol.name.toUpperCase()}!`, sub: `Ultra-rare secret symbol · +${money(r.secretSymbol.prize)}`, kind: 'big' });
        await wait(1500);
        setBanner(null);
      }
      if (hit) {
        skip.current = false;
        sfx.jackpotTrigger();
        setBanner({ title: 'PROGRESSIVE BONUS!', sub: 'Match 3 to win a pot', kind: 'big' });
        await wait(1300);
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
      setChargedReels([]);
      setStickyCells(new Set());
      setFeatureSplash(null);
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
        recent: r.recent || x.recent,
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
      const totalWon = Math.round((r.win + (hit?.amount || 0) + (r.secretSymbol?.prize || 0)) * 100) / 100;
      setWin({ amount: totalWon, x: r.x, isBuy: !!r.isBuy });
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

  async function doBuyFeature() {
    if (!v || busy || buyPending) return;
    if ((cash ?? v.bankroll) < BUY_COST) {
      setErr(`Need at least $${BUY_COST} to buy a feature.`);
      setBuyOpen(false);
      return;
    }
    unlockSfx();
    setErr('');
    setBuyPending(true);
    setBuyOpen(false);
    setBusy(true);
    skip.current = false;
    try {
      const requestId = makeRequestId();
      const r = await api('POST', '/slots/kyle-the-lamanite/buy', { requestId });
      // Visually show the exact -$500 debit immediately as the Vegas Buy Feature launches,
      // then roll up +payout to r.bankroll when the feature completes!
      if (typeof r.balanceAfterDebit === 'number') setCash(r.balanceAfterDebit);
      await replayResult(r, r.bet || 5);
    } catch (e) {
      setBusy(false);
      setErr(e.message || 'Buy Feature failed');
    } finally {
      setBuyPending(false);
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
    blocked: !!modal || !!engTab || !!hoardState || buyOpen,
  });
  const autoSpinCall = useRef(null);
  autoSpinCall.current = doSpin;
  autoRef.current = auto;

  if (!me) return <SignIn />;
  if (!v) return <div className="screen kyle-slots"><div className="kl-wrap">{err ? <div className="kl-err">{err}</div> : <div className="kl-note">Loading Kyle the Lamanite…</div>}</div></div>;

  const s = v.session;
  const onBreak = v.breakUntil && v.breakUntil > now;
  const dispWin = shownWin !== null ? shownWin : win?.amount;
  const curCash = cash ?? v.bankroll;
  const canBuy = !busy && !auto.locked && !onBreak && curCash >= BUY_COST;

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
            <span className="kl-cash num" data-test="slots-cash" title="Your bankroll (play money)">{money(curCash)}</span>
            <button type="button" className="btn ghost small" onClick={() => { const m = !muted; setMuted(m); setMute(m); }} aria-pressed={muted} aria-label={muted ? 'Unmute' : 'Mute'} data-test="slots-mute">{muted ? '🔇' : '🔊'}</button>
            <button type="button" className="btn ghost small" onClick={() => setModal({ kind: 'pays' })} disabled={busy || auto.locked} aria-label="Paytable & History" data-test="slots-pays">?</button>
            <button type="button" className="btn ghost small" onClick={endSession} disabled={busy || auto.locked || !s} data-test="slots-end">End</button>
          </div>
        </header>

        {/* Editorial Friberg Hero Marquee — full un-distorted painting + Tonight Best */}
        <div className="kl-marquee" data-test="kyle-marquee">
          <div className="kl-marquee-copy">
            <b>KYLE THE LAMANITE</b>
            <span>Sticky Wilds · Hold &amp; Spin · Hoard Pick · Wild Charge · Rebuke!</span>
          </div>
          {tonight?.best && <TonightBanner tonight={tonight} theme="squatch" />}
          <div className="kl-marquee-art">
            <img src={KYLE_ASSETS.hero} alt="Kyle the Lamanite — Hero Artwork" className="kl-marquee-img" draggable={false} />
          </div>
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
              className={`kl-machine ${hud?.kind === 'free' ? 'free' : ''} ${chargedReels.length ? 'charged' : ''} ${shake ? 'shake' : ''}`}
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
                    const isHeld = String(fx[i] || '').includes('held') || stickyCells.has(i);
                    const spinNow = spinning.includes(r) && !isHeld;
                    const sym = spinNow ? (reduced ? grid[i] : rand()) : (stickyCells.has(i) ? 'kyle_wild' : grid[i]);
                    return (
                      <div
                        key={k}
                        className={`kl-cell ${glow.has(i) ? 'glow' : ''} ${trig.has(i) && !spinNow ? 'trig' : ''} ${stickyCells.has(i) ? 'sticky' : ''} ${fx[i] || ''} s-${sym}`}
                        data-sym={sym}
                        data-cell={i}
                      >
                        <KyleSym s={sym} v={spinNow ? null : vals[i]} sticky={stickyCells.has(i)} />
                        {secretHit && secretHit.cell === i && !spinNow && <SecretOverlay secret={secretHit} />}
                      </div>
                    );
                  })}
                </div>
              ))}
              {flash && <div className="kl-flash" aria-hidden="true" />}
              {wave && <RebukeWave />}
              <KyleCoinShower active={shower} />

              {featureSplash && (
                <div className="kl-splash" data-test="kyle-feature-splash">
                  <img src={KYLE_ASSETS.hero} alt="" className="kl-splash-img" draggable={false} />
                  <div className="kl-splash-copy">
                    <small>{featureSplash.kicker}</small>
                    <b>{featureSplash.title}</b>
                    <span>{featureSplash.sub}</span>
                  </div>
                </div>
              )}

              {rebukeHero && (
                <div className="kl-rebuke-hero" data-test="kyle-rebuke-hero">
                  <img src={KYLE_ASSETS.hero} alt="Rebuke!" className="kl-rebuke-hero-img" draggable={false} />
                  <div className="kl-rebuke-hero-cap">
                    <b>REBUKE!</b>
                    <span>{rebukeHero.count} Kyles → {rebukeHero.targetName}</span>
                  </div>
                </div>
              )}

              {hoardState && (
                <div className="kl-hoard-overlay" data-test="kyle-hoard-pick">
                  <div className="kl-hoard-head">
                    <b>LAMANITE HOARD</b>
                    <span>Pick Kyle tiles · Find REBUKE! COLLECT ALL</span>
                    <button type="button" className="btn ghost small" onClick={() => hoardState.revealAll()} data-test="hoard-reveal-all">
                      Reveal All
                    </button>
                  </div>
                  <div className="kl-hoard-grid">
                    {HOARD_PORTRAITS.map((portrait, idx) => {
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
                            rev.type === 'prize' || rev.type === 'swept' ? (
                              <div className="kl-hoard-rev">
                                <img src={kylePhotoSrc(rev.photo || portrait)} alt="" className="kl-hoard-mini-img" draggable={false} />
                                <div>
                                  <b className="num">+{rev.val}×</b>
                                  <small>{money(Math.round(rev.val * hoardState.bet * 100) / 100)}</small>
                                </div>
                              </div>
                            ) : rev.type === 'collectAll' ? (
                              <div className="kl-hoard-rev">
                                <img src={KYLE_ASSETS.hero} alt="" className="kl-hoard-mini-img" draggable={false} />
                                <div>
                                  <b>REBUKE!</b>
                                  <small>COLLECT ALL{rev.mult > 1 ? ` · ${rev.mult}×` : ''}</small>
                                </div>
                              </div>
                            ) : (
                              <div className="kl-hoard-rev">
                                <img src={KYLE_ASSETS.hero} alt="" className="kl-hoard-mini-img" draggable={false} />
                                <div>
                                  <b>COLLECT</b>
                                  <small>{rev.mult > 1 ? `${rev.mult}× FINALE!` : 'TOTAL WON'}</small>
                                </div>
                              </div>
                            )
                          ) : (
                            <img src={KYLE_ASSETS.coin} alt="Pick Kyle Tile" className="kl-hoard-back-img" draggable={false} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                  : <><span>{hud.isBuy ? 'BUY · ' : ''}Free Spins: {hud.left}</span><span>Mult: {hud.mult}×</span><span>{hud.upLabel}</span><span>Total: {Math.round(hud.total * 10) / 10}×</span></>}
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
            {dispWin > 0 ? `Win ${money(dispWin)}${win?.x >= 1 ? ` (${fmtX(win.x)})` : ''}` : 'Ready to spin'}
          </div>

          <div className="kl-sess num">
            {s ? `${s.spins} spins · ${s.net >= 0 ? '+' : ''}${money(s.net)}` : '243 ways'}
          </div>

          <div className="kl-actions">
            <button
              type="button"
              className="kl-buy-btn"
              onClick={() => setBuyOpen(true)}
              disabled={!canBuy}
              title={curCash < BUY_COST ? `Need $${BUY_COST} bankroll to buy feature` : 'Buy Guaranteed Great Rebuke Free Spins ($500)'}
              data-test="slots-buy-feature"
            >
              BUY ${BUY_COST}
            </button>
            <button
              type="button"
              className={`kl-spin ${busy ? 'skip' : ''}`}
              onClick={() => (busy ? (skip.current = true) : doSpin())}
              disabled={(!busy && (auto.locked || onBreak || !v.maxBet)) || !!hoardState}
              data-test="slots-spin"
            >
              {busy ? 'SKIP' : onBreak ? 'ON BREAK' : 'SPIN'}
            </button>
          </div>
        </footer>

        <AutoSpinBar auto={auto} busy={busy} disabled={onBreak || !v.maxBet} />
        <div className="kl-note">{v.note}</div>
      </div>

      {/* #637 FunLayer Tiered Win Celebration (skippable) */}
      <WinCelebration
        celebration={celebration}
        amount={celMeta.amount}
        x={celMeta.x}
        theme="squatch"
        onSkip={() => { skip.current = true; }}
      />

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

      {/* Vegas $500 Buy Feature Confirm Sheet */}
      {buyOpen && (
        <div className="modal-bg" onClick={() => setBuyOpen(false)}>
          <div className="modal kl-buy-modal" onClick={(e) => e.stopPropagation()} data-test="buy-feature-modal">
            <div className="kl-buy-hero">
              <img src={KYLE_ASSETS.hero} alt="The Great Rebuke" className="kl-buy-img" draggable={false} />
              <div>
                <small className="kl-buy-kicker">VEGAS BUY FEATURE</small>
                <h2 style={{ margin: '2px 0 4px' }}>The Great Rebuke Free Spins</h2>
                <p style={{ margin: 0, fontSize: 12.5, opacity: 0.86 }}>
                  Guaranteed 3–5 Friberg scatters · <strong>Sticky Wild-Eyed Wilds</strong> + climbing multiplier up to 4× · Played at <strong>$5 bet</strong> (100×) · ~96.3% RTP.
                </p>
              </div>
            </div>
            <div className="kl-buy-summary">
              <div><span>Cost</span><strong className="num">$500.00</strong></div>
              <div><span>Current Balance</span><strong className="num">{money(curCash)}</strong></div>
              <div><span>After Debit</span><strong className="num">{money(Math.max(0, Math.round((curCash - BUY_COST) * 100) / 100))}</strong></div>
            </div>
            <div className="kl-buy-foot">
              <button type="button" className="btn ghost" onClick={() => setBuyOpen(false)} data-test="buy-feature-cancel">Cancel</button>
              <button type="button" className="kl-buy-confirm" onClick={doBuyFeature} disabled={curCash < BUY_COST || buyPending} data-test="buy-feature-confirm">
                Confirm Buy · $500
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && (
        <div className="modal-bg" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} data-test="slots-modal">
            {modal.kind === 'pays' && (
              <>
                <h2 style={{ marginTop: 0 }}>Kyle the Lamanite — Paytable &amp; Features</h2>
                <p style={{ fontSize: 12.5, opacity: 0.88, margin: '4px 0 8px', lineHeight: 1.45 }}>
                  <strong>243 ways</strong> · <strong>{v.rtp || '~97.0%'} Base RTP</strong> (incl. shared progressives) · <strong>$500 Buy Feature (~96.3% RTP)</strong> · <strong>Max win 2,500×</strong>.
                  <br />• <strong>Wild-Eyed Kyle Charge:</strong> 1–2 middle reels slam into full stacked Wilds with a <strong>2×</strong> multiplier.
                  <br />• <strong>&ldquo;Rebuke!&rdquo; Mystery Transform:</strong> The Friberg hero transforms 4–6 low Kyles into a matching Top-Tier Kyle.
                  <br />• <strong>Lamanite Hoard Pick Bonus:</strong> 4 coins → pick 9 Kyle photo tiles; hit <strong>REBUKE! COLLECT ALL</strong> to sweep the entire board!
                  <br />• <strong>Upside-Down Kyle Hold &amp; Spin:</strong> 5+ coins stick for 3 resetting respins with MINI (20×), MINOR (50×), MAJOR (200×) &amp; GRAND (1000×).
                  <br />• <strong>The Great Rebuke Free Spins:</strong> 3+ Friberg scatters → 8+ free spins with <strong>Sticky Wild-Eyed Wilds</strong>, climbing multiplier (up to 4×) &amp; retriggers.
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
                    <div className="kl-pay-txt"><b>Wild-Eyed Kyle</b><small>WILD · Sticky in Free Spins · Charge 2×</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_rebuke" compact /></div>
                    <div className="kl-pay-txt"><b>The Rebuke</b><small>3+ triggers 8+ Sticky-Wild Free Spins</small></div>
                  </div>
                  <div className="kl-pay-row">
                    <div className="kl-pay-ico"><KyleSym s="kyle_coin" v={5} compact /></div>
                    <div className="kl-pay-txt"><b>Upside-Down Kyle</b><small>4 = Hoard Pick · 5+ = Hold &amp; Spin</small></div>
                  </div>
                </div>
                {v.recent?.length > 0 && (
                  <div className="kl-hist" data-test="slots-history">
                    <h3>Recent Spins &amp; Buys</h3>
                    <div className="kl-hist-list">
                      {v.recent.slice(0, 6).map((h, i) => (
                        <div key={i} className="kl-hist-row">
                          <span>{h.buy ? 'Buy Feature ($500)' : `Spin ($${h.bet})`}{h.feature ? ` · ${h.feature}` : ''}</span>
                          <strong className="num">{h.win > 0 ? `+${money(h.win)} (${fmtX(h.x)})` : '$0'}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
