// "The Hobbit Hole" Slot Machine — horrible tiny college basement apartment theme (ZERO LOTR!).
// Server-authoritative (crypto.randomInt in server/slots/hobbitHole.js). Play money only.
// Features: CHEAP RENT Free Spins (2x -> 12x Rent Savings Multiplier) & 5 PEOPLE IN ONE BED (expanding wild bunk pile-on).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, useSession, refreshSession } from '../api.js';
import { navigate } from '../App.jsx';
import { SignIn } from '../Home.jsx';
import { useMedia } from '../ui.jsx';
import { HobbitSym, HOBBIT_SYM_META } from './hobbitArt.jsx';
import { hobbitSfx, isMuted, setMuted, unlockHobbit, silenceHobbit } from './hobbitSfx.js';
import { useAutoSpin, AutoSpinBar } from './AutoSpin.jsx';
import { AUTO, markSlotRequest } from './autoSpin.js';
import { startCheapRent, leftToPlay, beginFreeSpin, revealRetrigger } from './cheapRentCounter.js';
import { PotBar, PickEm, useJackpotPoll } from './Progressive.jsx';
import { DailySpinPill, EngagementModal, FindToast, SecretOverlay } from './Engagement.jsx';
import { celebrationTier, runCelebration, WinCelebration, TonightBanner, watchSlotsLeave } from './FunLayer.jsx';
import './hobbitHole.css';

const money = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const ALL_FILL = [
  'protein_shake', 'washer_dryer', 'weird_toilet', 'upstairs_couple',
  'french_toast', 'creepy_roommate', 'great_parking', 'bunk_bed', 'door_tie',
];
const randSym = () => ALL_FILL[Math.floor(Math.random() * ALL_FILL.length)];

const INITIAL_GRID = [
  'great_parking', 'french_toast', 'protein_shake',
  'door_tie', 'bunk_bed', 'weird_toilet',
  'creepy_roommate', 'bunk_bed', 'washer_dryer',
  'upstairs_couple', 'door_tie', 'french_toast',
  'great_parking', 'weird_toilet', 'creepy_roommate',
];

const BUNK_SLOTS = [
  { n: 1, short: 'Dude 1', mult: '1×' },
  { n: 2, short: 'Dude 2', mult: '1.5×' },
  { n: 3, short: 'Dude 3', mult: '2×' },
  { n: 4, short: 'GF #1',  mult: '2.5×' },
  { n: 5, short: 'GF #2',  mult: '4×' },
];

const RENT_LADDER = [1.5, 2, 2.5, 3.5, 5];

function winCells(grid, wins) {
  const on = new Set();
  for (const w of wins || []) {
    for (let r = 0; r < w.n; r++) {
      for (let k = 0; k < 3; k++) {
        const s = grid[r * 3 + k];
        if (s === w.sym || s === 'bunk_bed') on.add(r * 3 + k);
      }
    }
  }
  return on;
}

function winTier(x) {
  if (x >= 100) return { label: 'BASEMENT JACKPOT!', cls: 'tier-jackpot' };
  if (x >= 50)  return { label: 'LANDLORD SPECIAL!', cls: 'tier-mega' };
  if (x >= 20)  return { label: 'HUGE WIN!', cls: 'tier-huge' };
  if (x >= 8)   return { label: 'BIG WIN!', cls: 'tier-big' };
  if (x >= 3)   return { label: 'NICE!', cls: 'tier-nice' };
  return null;
}

export default function HobbitHolePage() {
  const { me } = useSession();
  const [v, setV] = useState(null);
  const [err, setErr] = useState('');
  const [bet, setBet] = useState(() => Number(localStorage.getItem('bba.hobbitSlots.bet')) || 1);
  const [turbo, setTurbo] = useState(() => localStorage.getItem('bba.hobbitSlots.turbo') === '1');
  const [grid, setGrid] = useState(INITIAL_GRID);
  const [spinning, setSpinning] = useState([]);
  const [anticipateReel, setAnticipateReel] = useState(-1);
  const [secretHit, setSecretHit] = useState(null);
  const [engTab, setEngTab] = useState(null);
  const [findToast, setFindToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [glow, setGlow] = useState(new Set());
  const [expandedReels, setExpandedReels] = useState([]);
  const [bunkLevel, setBunkLevel] = useState(0); // 0..5 occupants lit on meter
  const [shaking, setShaking] = useState(false);
  const [coins, setCoins] = useState(0); // increments to trigger coin burst
  const [cheapHud, setCheapHud] = useState(null); // { left, total, mult, totalSpins }
  const [bump, setBump] = useState(0); // increments when a retrigger adds spins (counter pop)
  const [trig, setTrig] = useState(new Set()); // trigger symbols pulsing during the reveal beat
  const [shownWin, setShownWin] = useState(null); // count-up display of the win
  const featurePace = useRef(false); // true during features: turbo / reduced motion never rush a feature
  const [banner, setBanner] = useState(null); // { title, sub, kind }
  const [win, setWin] = useState(null); // { amount, x }
  const [cash, setCash] = useState(null);
  const [muted, setMute] = useState(isMuted());
  const [modal, setModal] = useState(null); // { kind: 'pays'|'summary'|'reality'|'break', data }
  const [now, setNow] = useState(Date.now());
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  useEffect(() => { watchSlotsLeave(); }, []);
  const [jp, setJp] = useState(null); // progressive pots
  const [celebration, setCelebration] = useState(null); // tiered win celebration { tier, ms }
  const [tonight, setTonight] = useState(null); // biggest hit tonight (server)
  const [celebX, setCelebX] = useState(0);
  const [bonus, setBonus] = useState(null); // the pick-em, while it is open
  const [hotPot, setHotPot] = useState(null); // the pot just won
  const skip = useRef(false);
  const spinLock = useRef(false);
  const toastTimer = useRef(null);
  const showToast = (msg) => {
    if (!msg) return;
    setFindToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setFindToast(''), 3500);
  };
  const autoRef = useRef(null);
  const alive = useRef(true);
  const stageRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [, tick] = useState(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [!!v, !!me]);

  const load = async () => {
    const r = await api('GET', '/slots/hobbit-hole');
    setV(r);
    setCash(r.bankroll);
    setJp(r.progressive);
    setTonight(r.tonight || null);
    if (r.breakUntil) setModal({ kind: 'break', data: { until: r.breakUntil, summary: null } });
  };

  useEffect(() => {
    document.title = "The Hobbit Hole · Slots Parlor · Buffalo Bill's Academy";
    if (me) load().catch((e) => setErr(e.message));
  }, [me?.id]);

  useEffect(() => {
    if (v && bet > v.maxBet && v.maxBet) {
      const best = v.bets.filter((b) => b <= v.maxBet).at(-1);
      if (best) setBet(best);
    }
  }, [v?.maxBet]);

  useEffect(() => {
    try { localStorage.setItem('bba.hobbitSlots.bet', String(bet)); } catch { /* ignore */ }
  }, [bet]);

  useEffect(() => {
    try { localStorage.setItem('bba.hobbitSlots.turbo', turbo ? '1' : '0'); } catch { /* ignore */ }
  }, [turbo]);

  useJackpotPoll((r) => setJp(r['hobbit-hole']), { paused: busy });

  // Unlock on any interaction with this machine, including returning to a previously interrupted iOS audio session.
  useEffect(() => {
    alive.current = true;
    const unlock = () => { if (!isMuted()) unlockHobbit(); };
    const sync = () => setMute(isMuted());
    const events = ['pointerdown', 'touchend', 'click', 'keydown'];
    for (const e of events) window.addEventListener(e, unlock, { capture: true, passive: true });
    window.addEventListener('storage', sync);
    return () => {
      alive.current = false;
      for (const e of events) window.removeEventListener(e, unlock, true);
      window.removeEventListener('storage', sync);
      silenceHobbit();
    };
  }, []);

  // Reel blur ticker while spinning
  useEffect(() => {
    if (!spinning.length || reduced) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 65);
    return () => clearInterval(id);
  }, [spinning.length, reduced]);

  // Break countdown ticker
  useEffect(() => {
    if (modal?.kind !== 'break') return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [modal?.kind]);

  const wait = (ms) => new Promise((resolve) => {
    // Only an explicit Skip shortens a feature; turbo and reduced motion keep feature pacing so it can be enjoyed.
    if (skip.current || (reduced && !featurePace.current)) return resolve();
    const scaled = turbo && !featurePace.current ? Math.max(40, Math.round(ms * 0.45)) : ms;
    const id = setTimeout(resolve, scaled);
    const check = setInterval(() => {
      if (skip.current) { clearTimeout(id); clearInterval(check); resolve(); }
    }, 30);
    setTimeout(() => clearInterval(check), scaled + 50);
  });

  const cell = useMemo(() => {
    if (!size.w || !size.h) return 0;
    const maxW = Math.floor((size.w - 44) / 5);
    const maxH = Math.floor((size.h - 32) / 3);
    // a sideways phone has so little height that 44px cells would spill over the meters
    return Math.max(size.h < 160 ? 24 : 44, Math.min(118, maxW, maxH));
  }, [size.w, size.h]);

  const spinReels = async (targetGrid, { feature = false } = {}) => {
    setGlow(new Set());
    setExpandedReels([]);
    setAnticipateReel(-1);
    setSpinning([0, 1, 2, 3, 4]);
    hobbitSfx.spinStart();
    await wait(feature ? 420 : 240);

    let scattersSeen = 0;
    let teaseStep = 0;
    for (let r = 0; r < 5; r++) {
      // Honest near-miss drama: when exactly 2 door_tie scatters have landed and this reel can complete the 3rd,
      // slow down with rising pitch & amber glow — identical timing whether it hits or misses.
      if (scattersSeen === 2 && r >= 2 && !skip.current && !reduced) {
        teaseStep++;
        setAnticipateReel(r);
        hobbitSfx.anticipation(teaseStep);
        await wait(600 + teaseStep * 130);
      } else {
        await wait(feature ? (r === 0 ? 170 : 190) : r === 0 ? 110 : 120);
      }
      setGrid((prev) => {
        const next = [...prev];
        for (let k = 0; k < 3; k++) next[r * 3 + k] = targetGrid[r * 3 + k];
        return next;
      });
      setSpinning((prev) => prev.filter((x) => x !== r));
      setAnticipateReel(-1);
      hobbitSfx.reelStop(r);

      let reelScat = 0;
      for (let k = 0; k < 3; k++) if (targetGrid[r * 3 + k] === 'door_tie') reelScat++;
      if (reelScat > 0) {
        scattersSeen += reelScat;
        hobbitSfx.scatterLand(scattersSeen);
      }
    }
  };

  const playFiveInOneBed = async (feat, betAmt) => {
    setBanner({
      kind: 'bunk',
      title: feat.occupants === 5 ? '5 PEOPLE IN ONE BED!!' : `BUNK BED PILE-ON! (${feat.occupants}/5)`,
      sub: '3 dudes + 2 girlfriends · Expanding Wilds!',
    });
    setExpandedReels(feat.expandedReels);
    setGrid(feat.grid);
    setShaking(true);

    for (let i = 1; i <= feat.occupants; i++) {
      setBunkLevel(i);
      hobbitSfx.bunkCreak(i);
      await wait(i === 5 ? 360 : 210);
    }

    if (feat.occupants === 5) {
      hobbitSfx.fiveInOneBed();
      setCoins((c) => c + 1);
      setBanner({
        kind: 'five',
        title: '5 PEOPLE IN ONE BED!! 10×',
        sub: `All 3 dudes + 2 girlfriends crammed in! +${money(Math.round(feat.pay * betAmt * 100) / 100)}`,
      });
      await wait(950);
    } else {
      setBanner({
        kind: 'bunk',
        title: `${feat.occupants}/5 ON THE BUNK! ${feat.mult}×`,
        sub: `${feat.roster[feat.roster.length - 1]} piled on! +${money(Math.round(feat.pay * betAmt * 100) / 100)}`,
      });
      await wait(650);
    }
    setShaking(false);
    setGlow(winCells(feat.grid, feat.wins));
    await wait(450);
    setBanner(null);
  };

  const doSpin = async (autoRun) => {
    const automatic = !!autoRun && autoRun[AUTO] === true;
    const betNow = automatic ? autoRun.bet : bet;
    if (spinLock.current || (!automatic && autoRef.current?.controller.locked)) return;
    if (!v || (!automatic && (busy || modal)) || !alive.current || (automatic && autoRun.cancelled())) return;
    if (!automatic && (!v.maxBet || betNow > v.maxBet || autoRef.current?.openRef.current)) return;
    spinLock.current = true;
    try { return await performSpin(betNow, automatic); }
    finally { spinLock.current = false; }
  };

  const doDailyFreeSpin = async () => {
    if (spinLock.current || autoRef.current?.controller.locked || busy || modal || engTab || !alive.current) return;
    spinLock.current = true;
    try { return await performSpin(v?.engagement?.daily?.effectiveBet || 1, false, { dailyFree: true }); }
    finally { spinLock.current = false; }
  };

  const performSpin = async (betIn, automatic, { dailyFree = false } = {}) => {
    setErr('');
    setBusy(true);
    skip.current = false;
    setWin(null);
    setShownWin(null);
    setBanner(null);
    setTrig(new Set());
    featurePace.current = false;
    setBunkLevel(0);
    setHotPot(null);
    setSecretHit(null);
    if (!dailyFree) setCash((c) => (c != null ? Math.max(0, Math.round((c - betIn) * 100) / 100) : c));

    let resp;
    unlockHobbit();
    markSlotRequest();
    try {
      resp = dailyFree
        ? await api('POST', '/slots/daily-spin', { machine: 'hobbit-hole' })
        : await api('POST', '/slots/hobbit-hole/spin', automatic ? { bet: betIn, auto: true } : { bet: betIn });
    } catch (e) {
      setBusy(false);
      setErr(e.message || 'Spin failed');
      if (v) setCash(v.bankroll);
      if (e.until) setModal({ kind: 'break', data: { until: e.until, summary: null } });
      return { error: e.message || 'Spin failed' };
    }
    const bet = resp.bet || betIn;

    const res = resp.result;
    // already paid by the server; the meter keeps showing the won amount until the pick-em reveals it
    const hit = resp.progressiveWin;
    const pots = hit ? { ...resp.progressive, [hit.tier]: hit.amount, lastWin: jp?.lastWin ?? null } : resp.progressive;
    setJp(pots);
    await spinReels(res.grid);
    if (res.cheapRent || res.fiveInOneBed) {
      // punchy reveal beat: light up what triggered and hold so the player sees it before the feature starts
      featurePace.current = true;
      const sym = res.cheapRent ? 'door_tie' : 'bunk_bed';
      setTrig(new Set(res.grid.map((x, i) => (x === sym ? i : -1)).filter((i) => i >= 0)));
      await wait(res.cheapRent ? 1000 : 600);
    }

    // Show base bunk count if 1 bunk_bed landed without triggering pile-on
    if (!res.fiveInOneBed && res.bunkCount > 0) {
      setBunkLevel(res.bunkCount);
    }

    // Feature 1: 5 People in One Bed on base spin
    if (res.fiveInOneBed) {
      await playFiveInOneBed(res.fiveInOneBed, bet);
    } else if (res.wins?.length) {
      setGlow(winCells(res.grid, res.wins));
      if (res.basePay >= 5) hobbitSfx.winBig();
      else hobbitSfx.winSmall();
      await wait(380);
    }

    // Feature 2: CHEAP RENT Free Spins
    if (res.cheapRent) {
      const cr = res.cheapRent;
      hobbitSfx.cheapRentTrigger();
      setCoins((c) => c + 1);
      setBanner({
        kind: 'rent',
        title: "CHEAP RENT! $225/MO!",
        sub: `${cr.spinsAwarded} Free Spins · Escalating 2× → 12× Rent Multiplier!`,
      });
      await wait(1500);
      setBanner(null);
      setTrig(new Set());

      let running = cr.scatterPay;
      // Counter of ANNOUNCED spins only: starts at the spins awarded, grows when a retrigger is revealed.
      let counter = startCheapRent(cr.spinsAwarded);
      setCheapHud({ left: leftToPlay(counter), total: running, mult: 2, totalSpins: counter.awarded });
      await wait(500);
      for (let idx = 0; idx < cr.spins.length; idx++) {
        const fs = cr.spins[idx];
        // show the spins left INCLUDING this one, then count it as played
        setCheapHud({ left: leftToPlay(counter), total: running, mult: fs.rentMult, totalSpins: counter.awarded });
        counter = beginFreeSpin(counter);
        setBunkLevel(0);
        await spinReels(fs.grid, { feature: true });

        if (fs.bunk) {
          await playFiveInOneBed(fs.bunk, bet);
        } else if (fs.wins?.length) {
          setGlow(winCells(fs.finalGrid, fs.wins));
          if (fs.pay >= 8) hobbitSfx.winBig();
          else hobbitSfx.winSmall();
        }

        running = Math.round((running + fs.pay) * 1000) / 1000;
        setCheapHud({ left: leftToPlay(counter), total: running, mult: fs.nextRentMult, totalSpins: counter.awarded });

        if (fs.retrigger > 0) {
          const before = leftToPlay(counter);
          const rt = revealRetrigger(counter, fs.retrigger);
          counter = rt.state;
          hobbitSfx.cheapRentTrigger();
          setTrig(new Set(fs.grid.map((x, i) => (x === 'door_tie' ? i : -1)).filter((i) => i >= 0)));
          setBanner({ kind: 'rent retrig', title: `+${rt.added} MORE FREE SPINS!`, sub: 'Lease renewed at $225/mo!' });
          await wait(450);
          // tick the remaining-spins counter up, one spin at a time
          for (let k = 1; k <= rt.added; k++) {
            setCheapHud({ left: before + k, total: running, mult: fs.nextRentMult, totalSpins: counter.awarded, bump: true });
            setBump((b) => b + 1);
            hobbitSfx.winTick(k);
            await wait(170);
          }
          setCoins((c) => c + 1);
          await wait(900);
          setBanner(null);
          setTrig(new Set());
          setCheapHud({ left: leftToPlay(counter), total: running, mult: fs.nextRentMult, totalSpins: counter.awarded });
        } else {
          await wait(fs.pay > 0 ? 420 : 220);
        }
      }

      setBanner({
        kind: 'rent',
        title: 'CHEAP RENT COMPLETE!',
        sub: `Total Bonus: ${money(Math.round(cr.totalPay * bet * 100) / 100)} (Peak ${cr.maxRentMult}×)`,
      });
      setCoins((c) => c + 1);
      hobbitSfx.winBig();
      await wait(1000);
      setBanner(null);
      setCheapHud(null);
    }

    // Final win display & tier banner
    const tier = winTier(resp.x);
    setWin({ amount: resp.win, x: resp.x });
    if (resp.win > 0) await countUp(resp.win);
    // 5x+ gets a tiered celebration (it replaces the old 5x+ tier banners); under 5x stays exactly as before.
    const celeb = celebrationTier(resp.x, resp.win, bet);
    if (celeb) {
      setCelebX(resp.x);
      if (resp.tonight) setTonight(resp.tonight);
      await runCelebration({ tier: celeb, setCelebration, skipRef: skip, turbo, reduced, sound: (t) => hobbitSfx.celebrate(t) });
    } else if (tier) {
      setCoins((c) => c + 1);
      if (resp.x >= 8) hobbitSfx.winBig();
      setBanner({ kind: tier.cls, title: tier.label, sub: `${money(resp.win)} (${resp.x.toFixed(1)}×)` });
      await wait(850);
      setBanner(null);
    } else if (resp.win > 0 && !res.cheapRent && !res.fiveInOneBed) {
      hobbitSfx.winSmall();
    }

    if (resp.secretSymbol) {
      setSecretHit(resp.secretSymbol);
      hobbitSfx.secret();
      setCoins((c) => c + 1);
      setBanner({
        kind: 'tier-jackpot',
        title: `✦ ${resp.secretSymbol.name.toUpperCase()}!`,
        sub: `Ultra-rare secret symbol · +${money(resp.secretSymbol.prize)}`,
      });
      await wait(1600);
      setBanner(null);
    }

    if (hit) {
      skip.current = false;
      featurePace.current = true;
      hobbitSfx.jackpotTrigger();
      setBanner({ kind: 'tier-jackpot', title: 'PROGRESSIVE BONUS!', sub: 'Match 3 to win a pot' });
      await wait(1500);
      setBanner(null);
      await new Promise((done) => setBonus({ ...hit, bankroll: resp.bankroll, pots, done }));
      setBonus(null);
      setJp(resp.progressive);
      setHotPot(hit.tier);
      setWin({ amount: Math.round((resp.win + hit.amount) * 100) / 100, x: resp.x });
      setShownWin(null);
    }

    setCash(resp.bankroll);
    setCelebration(null);
    if (resp.tonight) setTonight(resp.tonight);
    setV((prev) => prev ? {
      ...prev,
      bankroll: resp.bankroll,
      maxBet: resp.maxBet,
      session: resp.session,
      engagement: resp.engagement ? { ...prev.engagement, daily: resp.engagement.daily || prev.engagement?.daily, equippedTitle: resp.engagement.equippedTitle ?? prev.engagement?.equippedTitle } : prev.engagement,
    } : prev);
    if (resp.engagement?.newTitles?.length) {
      const nt = resp.engagement.newTitles[0];
      showToast(`${nt.badge} Title Unlocked: ${nt.title}!`);
    } else if (resp.engagement?.newFinds?.length) {
      showToast(`✦ New Collection Find: ${resp.engagement.newFinds[0].name}`);
    }
    if (resp.secretSymbol) {
      setWin({ amount: Math.round((resp.win + (hit?.amount || 0) + resp.secretSymbol.prize) * 100) / 100, x: resp.x });
    }
    setBusy(false);
    refreshSession();

    if (resp.breakUntil) {
      setModal({ kind: 'break', data: { until: resp.breakUntil, summary: resp.reality } });
    } else if (resp.reality) {
      setModal({ kind: 'reality', data: resp.reality });
    }
    return resp;
  };

  const auto = useAutoSpin({
    spin: (run) => autoSpinCall.current(run),
    balance: cash ?? v?.bankroll ?? 0,
    maxBet: v?.maxBet || 0,
    bet,
    playerId: me?.id,
    unlock: unlockHobbit,
    blocked: !!modal,
  });
  const autoSpinCall = useRef(null);
  autoSpinCall.current = doSpin;
  autoRef.current = auto;

  // juicy win count-up in the WIN readout (display only; the bankroll comes from the server)
  const countUp = async (total) => {
    if (skip.current || (reduced && !featurePace.current)) { setShownWin(total); return; }
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      if (skip.current) break;
      setShownWin(Math.round(((total * i) / steps) * 100) / 100);
      if (i % 2 === 0) hobbitSfx.winTick(i);
      await wait(i < steps ? 45 : 0);
    }
    setShownWin(total);
  };

  // Spacebar spin shortcut
  useEffect(() => {
    const onKey = (e) => {
      if (autoRef.current?.openRef.current || autoRef.current?.controller.locked || e.target?.closest?.('input,textarea,select')) return;
      if (e.code === 'Space' && !modal && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (busy) skip.current = true;
        else doSpin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const endSession = async () => {
    if (busy || autoRef.current?.controller.locked) return;
    const r = await api('POST', '/slots/hobbit-hole/end');
    setV((prev) => prev ? { ...prev, session: null, bankroll: r.bankroll } : prev);
    if (r.summary) setModal({ kind: 'summary', data: r.summary });
  };

  if (!me) {
    return (
      <div className="screen hh-screen">
        <div className="hh-empty panel">
          <h1 className="western">The Hobbit Hole</h1>
          <p>Sign in to play The Hobbit Hole slots (play money only).</p>
          <SignIn />
        </div>
      </div>
    );
  }
  if (!v) {
    return <div className="screen hh-screen"><div className="hh-empty muted">{err || 'Flickering the basement fluorescent…'}</div></div>;
  }

  const allowed = v.bets.filter((b) => b <= v.maxBet);
  const bi = v.bets.indexOf(bet);
  const s = v.session;
  const breakLeft = modal?.kind === 'break' ? Math.max(0, modal.data.until - now) : 0;

  return (
    <div className={`screen hh-screen ${reduced ? 'rm' : ''} ${cheapHud ? 'cheap-mode' : ''} ${shaking ? 'hh-shake' : ''}`} data-test="hobbit-slots">
      <div className="hh-cabinet">
        {/* Exposed basement copper pipe across the top */}
        <div className="hh-pipe" aria-hidden="true">
          <span className="hh-pipe-collar c1" />
          <span className="hh-pipe-collar c2" />
          <span className="hh-pipe-collar c3" />
        </div>

        {/* Header */}
        <header className="hh-head">
          <div className="hh-head-l">
            <button className="btn ghost small hh-back" onClick={() => { auto.controller.stop('left'); navigate('/slots'); }} disabled={busy} data-test="hh-back">← Room</button>
            <div className="hh-title">
              <h1>THE HOBBIT HOLE</h1>
              <span className="hh-neon-tag">RENT $225/MO</span>
            </div>
          </div>
          <div className="hh-head-r">
            {v.engagement?.enabled && (
              <>
                <DailySpinPill daily={v.engagement.daily} disabled={busy || auto.locked} onClaim={doDailyFreeSpin} onOpenInfo={() => setEngTab('daily')} />
                <button className="btn ghost small se-icon-btn" onClick={() => setEngTab('leaderboard')} disabled={busy || auto.locked} aria-label="Weekly leaderboard" title="Weekly leaderboard" data-test="hh-board-btn">🏆</button>
                <button className="btn ghost small se-icon-btn" onClick={() => setEngTab('collections')} disabled={busy || auto.locked} aria-label="Symbol collections" title="Symbol collections" data-test="hh-col-btn">✦</button>
              </>
            )}
            <span className="hh-cash num" data-test="hh-cash">{money(cash ?? v.bankroll)}</span>
            <button
              className={`btn ghost small hh-turbo ${turbo ? 'on' : ''}`}
              onClick={() => setTurbo((t) => !t)}
              aria-pressed={turbo}
              title="Turbo spin speed"
              data-test="hh-turbo"
            >⚡</button>
            <button
              className="btn ghost small"
              onClick={() => { const m = !muted; setMuted(m); setMute(m); }}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute' : 'Mute'}
              data-test="hh-mute"
            >{muted ? '🔇' : '🔊'}</button>
            <button className="btn ghost small" onClick={() => setModal({ kind: 'pays' })} disabled={busy || auto.locked} aria-label="Paytable" data-test="hh-pays">?</button>
            <button className="btn ghost small hh-end" onClick={endSession} disabled={busy || auto.locked || !s} data-test="hh-end">End</button>
          </div>
        </header>

        <PotBar theme="hobbit" jp={jp} hot={hotPot} />

        {/* Feature Strip: Bunk Bed Occupancy Meter OR Cheap Rent Multiplier Ladder */}
        <div className="hh-feature-bar" data-test="hh-feature-bar">
          {cheapHud ? (
            <div className="hh-rent-hud" data-test="hh-rent-hud">
              <span className={`hh-rent-pill ${cheapHud.bump ? 'bump' : ''}`}>CHEAP RENT · <b key={bump} className={cheapHud.bump ? 'bump' : ''} data-test="hh-rent-left">{cheapHud.left}</b> LEFT{cheapHud.bump ? <em className="hh-rent-added">+</em> : null}</span>
              <div className="hh-ladder">
                {RENT_LADDER.map((m) => (
                  <span key={m} className={`hh-step ${cheapHud.mult === m ? 'active' : cheapHud.mult > m ? 'done' : ''}`}>{m}×</span>
                ))}
              </div>
              <span className="hh-rent-tot num">{money(Math.round(cheapHud.total * bet * 100) / 100)}</span>
            </div>
          ) : (
            <div className="hh-bunk-meter" data-test="hh-bunk-meter">
              <span className="hh-bunk-label">5 IN ONE BED</span>
              <div className="hh-bunk-slots">
                {BUNK_SLOTS.map((slot) => (
                  <div
                    key={slot.n}
                    className={`hh-bunk-pip ${bunkLevel >= slot.n ? 'lit' : ''} ${slot.n === 5 && bunkLevel === 5 ? 'max' : ''}`}
                  >
                    <span className="pip-who">{slot.short}</span>
                    <span className="pip-m">{slot.mult}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Reel Stage */}
        <div className="hh-stage" ref={stageRef}>
          <TonightBanner tonight={tonight} theme="hobbit" />
          <div
            className="hh-reels"
            style={{ '--hh-cell': `${cell}px`, visibility: cell ? 'visible' : 'hidden' }}
            data-test="hh-machine"
          >
            {[0, 1, 2, 3, 4].map((r) => {
              const isSpinning = spinning.includes(r);
              const isExpanded = expandedReels.includes(r);
              const isAnticipating = anticipateReel === r;
              return (
                <div
                  key={r}
                  className={`hh-reel ${isSpinning ? 'spin' : ''} ${isExpanded ? 'wild-reel' : ''} ${isAnticipating ? 'anticipate' : ''}`}
                >
                  {[0, 1, 2].map((k) => {
                    const i = r * 3 + k;
                    const sym = isSpinning ? (reduced ? grid[i] : randSym()) : grid[i];
                    return (
                      <div
                        key={k}
                        className={`hh-cell ${glow.has(i) ? 'glow' : ''} ${trig.has(i) && !isSpinning ? 'trig' : ''} ${sym === 'bunk_bed' ? 'is-wild' : ''} ${sym === 'door_tie' ? 'is-scat' : ''}`}
                        data-sym={sym}
                        data-cell={i}
                      >
                        <HobbitSym s={sym} />
                        {secretHit && secretHit.cell === i && !isSpinning && <SecretOverlay secret={secretHit} />}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Coin fountain particles */}
            {coins > 0 && !reduced && (
              <div key={coins} className="hh-coins" aria-hidden="true">
                {Array.from({ length: 18 }).map((_, idx) => (
                  <span
                    key={idx}
                    className="hh-coin"
                    style={{
                      '--dx': `${((idx * 37) % 100) - 50}%`,
                      '--dl': `${(idx % 6) * 0.06}s`,
                      '--rx': `${((idx * 53) % 240) - 120}px`,
                    }}
                  >$</span>
                ))}
              </div>
            )}

            <WinCelebration celebration={celebration} amount={win?.amount ?? 0} x={celebX} theme="hobbit" onSkip={() => { skip.current = true; }} />
            {/* Feature & Win Tier Banner */}
            {banner && (
              <div className={`hh-banner b-${banner.kind}`} role="status" data-test="hh-banner">
                <b>{banner.title}</b>
                {banner.sub && <span>{banner.sub}</span>}
              </div>
            )}
          </div>
        </div>

        <AutoSpinBar auto={auto} balance={cash ?? v.bankroll} bet={bet} theme="hobbit" overlay={!!bonus}
          disabled={auto.locked ? false : busy || !!modal || !v.maxBet || bet > v.maxBet} />

        {/* Bottom Controls */}
        <div className="hh-controls">
          <div className="hh-bet" aria-label="Bet">
            <button className="btn ghost small" onClick={() => setBet(v.bets[Math.max(0, bi - 1)])} disabled={busy || auto.locked || bi <= 0} aria-label="Lower bet" data-test="hh-bet-down">−</button>
            <span className="hh-betv num" data-test="hh-bet">{money(bet)}</span>
            <button className="btn ghost small" onClick={() => setBet(v.bets[Math.min(v.bets.length - 1, bi + 1)])} disabled={busy || auto.locked || !allowed.includes(v.bets[bi + 1])} aria-label="Raise bet" data-test="hh-bet-up">+</button>
          </div>

          {busy ? (
            <button className="btn hh-spin skip" onClick={() => { skip.current = true; }} data-test="hh-skip">SKIP ›</button>
          ) : (
            <button
              className="btn hh-spin"
              onClick={() => doSpin()}
              disabled={auto.locked || !v.maxBet || bet > v.maxBet || !!modal}
              data-test="hh-spin"
            >SPIN</button>
          )}

          <div className="hh-win" role="status" data-test="hh-win">
            {err ? <span className="err">{err}</span>
              : win ? (win.amount > 0 ? <><span className="muted">WIN</span> <b className="num hh-win-num" data-test="hh-win-amount">{money(shownWin ?? win.amount)}</b></> : <span className="muted">No win</span>)
              : <span className="muted">243 Ways · Max {money(v.maxBet)}</span>}
          </div>

          <div className="hh-sess small muted" data-test="hh-session">
            {s ? <>Session: <span className="num">{s.spins}</span> spins · net <span className={`num ${s.net >= 0 ? 'pos' : 'neg'}`}>{s.net >= 0 ? '+' : '−'}{money(Math.abs(s.net))}</span></> : 'New session'}
          </div>
        </div>
      </div>

      <FindToast toast={findToast} />
      {engTab && <EngagementModal initialTab={engTab} onClose={() => setEngTab(null)} />}
      {bonus && <PickEm theme="hobbit" win={bonus} sfx={hobbitSfx} onDone={bonus.done} />}

      {/* Modals: Paytable / Session Summary / Reality / Break */}
      {modal && (
        <div className="hh-modal-bg" onClick={() => modal.kind !== 'break' && setModal(null)}>
          <div className="hh-modal panel" onClick={(e) => e.stopPropagation()} data-test="hh-modal">
            {modal.kind === 'pays' && (
              <>
                <div className="hh-modal-head">
                  <h2>The Hobbit Hole · Paytable</h2>
                  <button className="btn ghost small" onClick={() => setModal(null)}>×</button>
                </div>
                <div className="hh-pay-feats">
                  <div className="hh-pf">
                    <b>CHEAP RENT (3+ Tie on the Door)</b>
                    <p>8 / 12 / 16 Free Spins + instant scatter pay. Every win climbs the Rent Savings Multiplier: <b>1.5× → 2× → 2.5× → 3.5× → 5×</b>! 2+ ties retrigger.</p>
                  </div>
                  <div className="hh-pf">
                    <b>5 PEOPLE IN ONE BED (Makeshift Bunk Bed Wilds)</b>
                    <p>2+ Bunk Beds (or a surprise pile-on) expand into FULL WILD REELS as 3 dudes + 2 girlfriends cram in: <b>1.5× → 2× → 2.5× → 4×</b>!</p>
                  </div>
                </div>
                <p className="small muted">
                  <b>PROGRESSIVE:</b> 2% of every bet feeds this machine's Mini, Major and Grand pots. The pick-em bonus hits 1 in 12,500 spins per $1 bet ($10: 1 in 1,250; $100: 1 in 125) and pays Mini 639, Major 160 and Grand 1 time out of 800. The Grand starts at $100,000 and is a true long shot: 1 in 10,000,000 spins per $1 bet (1 in 100,000 at $100). It adds about 3.7% on top of the machine's ~97.3% base return.
                </p>
                <div className="hh-pay-grid">
                  {Object.keys(HOBBIT_SYM_META).map((sym) => {
                    const meta = HOBBIT_SYM_META[sym];
                    const p = v.paytable?.[sym];
                    return (
                      <div key={sym} className="hh-pay-row">
                        <div className="hh-pay-ico"><HobbitSym s={sym} /></div>
                        <div className="hh-pay-info">
                          <b>{meta.name}</b>
                          <span className="small muted">{p ? `3: ${p[0]}× · 4: ${p[1]}× · 5: ${p[2]}×` : meta.tier}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="small muted hh-pay-foot">243 ways left to right · Max win 2,500× bet · ~97.3% base RTP · Play money only.</p>
              </>
            )}

            {(modal.kind === 'summary' || modal.kind === 'reality' || modal.kind === 'break') && (
              <>
                <div className="hh-modal-head">
                  <h2>{modal.kind === 'break' ? 'Basement Break Time' : modal.kind === 'reality' ? 'Session Check-In' : 'Session Summary'}</h2>
                </div>
                {modal.data?.summary || (modal.kind !== 'break' && modal.data) ? (() => {
                  const d = modal.kind === 'break' ? modal.data.summary : modal.data;
                  return (
                    <div className="hh-sum">
                      <div><span>Spins</span><b className="num">{d.spins}</b></div>
                      <div><span>Wagered</span><b className="num">{money(d.wagered)}</b></div>
                      <div><span>Won</span><b className="num">{money(d.won)}</b></div>
                      <div><span>Net</span><b className={`num ${d.net >= 0 ? 'pos' : 'neg'}`}>{d.net >= 0 ? '+' : '−'}{money(Math.abs(d.net))}</b></div>
                      <div><span>Biggest</span><b className="num">{money(d.biggest)} ({d.biggestX}×)</b></div>
                    </div>
                  );
                })() : null}
                {modal.kind === 'break' && (
                  <p className="small muted">Machine resting for {Math.ceil(breakLeft / 1000)}s. Stretch your legs!</p>
                )}
                <div className="hh-modal-actions">
                  {modal.kind === 'reality' && <button className="btn ghost" onClick={() => { setModal(null); endSession(); }}>End session</button>}
                  {modal.kind === 'summary' && <button className="btn" onClick={() => setModal(null)}>Keep playing</button>}
                  {modal.kind === 'break' && <button className="btn" disabled={breakLeft > 0} onClick={() => setModal(null)}>{breakLeft > 0 ? 'Resting…' : 'Back to the reels'}</button>}
                  <button className="btn ghost" onClick={() => navigate('/slots')}>Back to Slots Room</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
