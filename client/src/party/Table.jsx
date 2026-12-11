// /party/CODE: one Hoedown. The lobby, then the board. Everything that happened since you last looked plays back as
// animation from the game's feed (dice, hops, bulletins, the wheel, the buckle), then the controls come back to you.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getLegacy } from '../api.js';
import { navigate } from '../App.jsx';
import { refreshTurns } from '../turns/useTurns.js';
import { MG } from '../../../server/party/minigames.js';
import { ITEMS } from '../../../server/party/rules.js';
import { Board, SPACES, RIDES, DETOUR } from './Board.jsx';
import { castTable } from './p5/art.js';
import { Runner } from './Runner.jsx';
import { Head, BugPic, Mute, Wordmark, GameArt } from './bits.jsx';
import { Dice, EventCard, Wheel, Banner, Intro, MgIntro, MgResults, Finale, BuckleParty, Sheet } from './Overlays.jsx';
import { ITEM_ICON, MODE_LABEL, money, left, ordinal, FORK_LABEL } from './copy.js';
import { sfx, buzz, SEAT_COLORS } from './kit.js';
import { calhounSrc } from './p5/calhoun.js';
import { TurnCutIn, Wipe } from './p5/Flourish.jsx';
import { startPlan, nextSeen } from './playback.js';
import { roster, DEFAULT_PICK } from '../../../server/party/roster.js';

export const HATS = ['#6b4426', '#2b2b33', '#c9b28a', '#7a2f2a'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const truthOf = (g) => ({ pos: g.players.map((p) => p.pos), nug: g.players.map((p) => p.nuggets), buc: g.players.map((p) => p.buckles), items: g.players.map((p) => [...p.items]), bk: g.bucklePos, traps: { ...g.traps }, gates: { bridge: true, ...g.gates } });
const clone = (d) => ({ pos: [...d.pos], nug: [...d.nug], buc: [...d.buc], items: d.items.map((x) => [...x]), bk: d.bk, traps: { ...d.traps }, gates: { bridge: true, ...d.gates }, at: d.at ? { ...d.at } : undefined });
/** A fork option's name: which route it starts (the landing's east option is the detour over the ford). */
const forkName = (to) => (to === DETOUR ? 'East ford' : FORK_LABEL[SPACES[to].route] || 'Main trail');
const SEEN = (code, id) => `hoedown.seen.${code}.${id}`;

export default function Table({ code, me }) {
  const [v, setV] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const skew = useRef(0);
  const take = useCallback((x) => { if (!x || !x.code) return; skew.current = x.now - Date.now(); setV(x); }, []);
  const load = useCallback(() => api('GET', `/party/tables/${code}`).then(take).catch((e) => setErr(e.message)), [code, take]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const iv = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 4000);
    return () => clearInterval(iv);
  }, [load]);
  const act = useCallback(async (path, body) => {
    setBusy(true); setErr('');
    try { const x = await api('POST', `/party/tables/${code}/${path}`, body); if (x?.code) take(x); else await load(); refreshTurns(); return x; } catch (e) { setErr(e.message); sfx.bad(); return null; } finally { setBusy(false); }
  }, [code, take, load]);
  if (!v) return <div className="hd hd-paper"><div className="hd-center">{err ? <><p className="hd-err">{err}</p><button className="hd-btn hd-primary" onClick={() => navigate('/party')}>Back</button></> : <Wordmark />}</div></div>;
  const seated = v.seats.map((s, i) => ({ ...s, hat: HATS[i], color: SEAT_COLORS[i] })); const casts = castTable(seated);
  const people = seated.map((p, i) => ({ ...p, cast: casts[i] }));
  const ctx = { v, me, people, act, busy, err, setErr, skew, load };
  if (v.status === 'lobby') return <Lobby {...ctx} />;
  if (v.status === 'cancelled') return <Ended title="Called off" line="Everyone's buy-in went back to their bank." />;
  return <Game {...ctx} />;
}

function Ended({ title, line }) {
  return <div className="hd hd-paper"><div className="hd-center hd-ended"><p className="hd-kicker">THE GFR Party</p><h2>{title}</h2><p>{line}</p><button className="hd-btn hd-primary" onClick={() => navigate('/party')}>Back to THE GFR Party</button></div></div>;
}

// ------------------------------------------------------------------ lobby
function Lobby({ v, me, people, act, busy, err }) {
  const mine = v.me >= 0, url = `${window.location.origin}/party/${v.code}`;
  const [copied, setCopied] = useState(false);
  const humans = v.seats.filter((s) => !s.bot).length;
  const canStart = v.isHost && v.seats.length >= 2 && (!v.settings.buyIn || humans >= 2);
  const picks = roster(), mySeat = people[v.me], myPick = mySeat?.pick || DEFAULT_PICK;
  return (
    <div className="hd hd-paper" data-test="hd-lobby">
      <div className="hd-top"><button className="hd-link" onClick={() => navigate('/party')}>← GFR Party</button><Mute /></div>
      <header className="hd-lobby-head">
        <p className="hd-kicker">Lobby · {v.code}</p>
        <h2 className="hd-title">{v.name}</h2>
        <div className="hd-facts">
          <span><b>{v.settings.rounds}</b> rounds</span>
          <span><b>{v.settings.buyIn ? money(v.settings.buyIn) : 'Free'}</b> buy-in</span>
          <span><b>{v.settings.bets ? 'On' : 'Off'}</b> side bets</span>
          <span><b>24h</b> a move</span>
        </div>
      </header>
      <div className="hd-seats">
        {[0, 1, 2, 3].map((i) => {
          const s = people[i];
          return s ? (
            <div key={i} className="hd-seat" style={{ '--c': SEAT_COLORS[i] }} data-test="hd-seat">
              <div className="hd-seat-pic"><Head person={s} size={58} hat={s.hat} /><BugPic bug={s.bug} size={30} className="hd-seat-bug" /></div>
              <b>{s.name}{s.id === me.id ? ' (you)' : ''}</b>
              <small>{s.bot ? 'CPU cousin' : v.hostId === s.id ? 'Host' : 'Saddled up'}</small>
              {s.pick && s.pick !== 'me' && <em className="hd-seat-pick">{picks.find((r) => r.id === s.pick)?.name}</em>}
            </div>
          ) : <div key={i} className="hd-seat empty"><span>Open seat</span></div>;
        })}
      </div>
      {mine && (
        <div className="hd-picker" data-test="hd-picker">
          <p className="hd-label">Ride as</p>
          <div className="hd-picker-grid">
            {picks.map((r) => (
              <button key={r.id} className={`hd-pick ${myPick === r.id ? 'on' : ''}`} disabled={busy} aria-pressed={myPick === r.id} onClick={() => act('pick', { pick: r.id }).then((x) => x && sfx.tap())} data-test="hd-pick" data-pick={r.id}>
                <Head person={{ ...mySeat, pick: r.id }} size={40} />
                <b>{r.name}</b>
              </button>
            ))}
          </div>
          <p className="hd-fine">{picks.find((r) => r.id === myPick)?.blurb}</p>
        </div>
      )}
      {v.settings.buyIn > 0 && <div className="hd-pot"><span className="hd-pot-label">Pot</span><b>{money(v.pot)}</b><small>{v.shares.map((x, i) => `${ordinal(i + 1)} ${Math.round(x * 100)}%`).join(' · ')}</small></div>}
      <div className="hd-lobby-actions">
        {!mine && <button className="hd-btn hd-primary hd-wide" disabled={busy || (v.settings.buyIn > (v.bankroll ?? 0))} onClick={() => act('join').then((x) => x && sfx.coin())} data-test="hd-join">{v.settings.buyIn ? `Join · ${money(v.settings.buyIn)} buy-in` : 'Join'}</button>}
        {mine && <button className="hd-btn hd-wide hd-invite" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* no clipboard */ } }}>{copied ? 'Link copied' : 'Copy invite link'}</button>}
        {v.isHost && <div className="hd-row hd-cpu-row"><button className="hd-btn hd-ghost" disabled={busy || !v.seats.some((s) => s.bot)} onClick={() => act('cpu', { add: false })}>− CPU</button><button className="hd-btn hd-ghost" disabled={busy || v.seats.length >= 4} onClick={() => act('cpu', { add: true })} data-test="hd-add-cpu">+ CPU</button></div>}
        {v.isHost && <button className="hd-btn hd-primary hd-wide" disabled={busy || !canStart} onClick={() => act('start').then((x) => x && sfx.fanfare())} data-test="hd-start">{v.seats.length < 2 ? 'Needs one more seat' : v.settings.buyIn && humans < 2 ? 'A buy-in needs two people' : 'Start the party'}</button>}
        {mine && !v.isHost && <p className="hd-fine hd-center-text">Waiting on the host to start.</p>}
        {err && <p className="hd-err">{err}</p>}
        {mine && <button className="hd-link hd-leave" onClick={() => act(v.isHost ? 'cancel' : 'leave').then(() => navigate('/party'))}>{v.isHost ? 'Call it off' : 'Leave'}{v.settings.buyIn ? ' (buy-in comes back)' : ''}</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the game
function useClock(skew) { const [, set] = useState(0); useEffect(() => { const iv = setInterval(() => set((n) => n + 1), 1000); return () => clearInterval(iv); }, []); return Date.now() + skew.current; }

function Game({ v, me, people, act, busy, err, skew, load }) {
  const g = v.game, mySeat = v.me;
  const now = useClock(skew);
  const truth = useMemo(() => truthOf(g), [g.seq, g.bucklePos, g.gates?.bridge, JSON.stringify(g.players.map((p) => [p.pos, p.nuggets, p.buckles, p.items]))]);
  // ---- playback state
  const [disp, setDisp] = useState(null);
  const dispRef = useRef(null); const put = (d) => { dispRef.current = d; setDisp(d); };
  const [fx, setFx] = useState(null);           // the overlay playing right now
  const [hops, setHops] = useState({}), [bumps, setBumps] = useState({});
  const [actor, setActor] = useState(null);     // whose piece the camera follows during playback
  const [playing, setPlaying] = useState(false);
  const [overview, setOverview] = useState(false);
  const queue = useRef([]), lastQueued = useRef(0), running = useRef(false), skipTok = useRef(0), waitTap = useRef(null);
  const seenKey = SEEN(v.code, me.id);
  const seen = () => { try { return Number(localStorage.getItem(seenKey)) || 0; } catch { return 0; } };
  const markSeen = (n) => { try { const s = seen(), v = nextSeen(s, n); if (v !== s) localStorage.setItem(seenKey, String(v)); } catch { /* private */ } };

  // First load: pick the starting picture and what to replay (playback.js). A long backlog, or a game you have never
  // watched that is already under way, goes straight to where the board stands and offers the replay.
  const [missed, setMissed] = useState(null);
  const full = useRef(false); // a replay you asked for plays at full pace, seen or not
  useEffect(() => {
    if (disp) return;
    const feed = g.feed || [], plan = startPlan(feed, seen(), { round: g.round });
    if (plan.mode === 'truth') {
      put(truth); lastQueued.current = g.seq;
      if (plan.missed) { markSeen(g.seq); setMissed(plan); }
      return;
    }
    put(clone(plan.base)); queue.current = plan.queue.slice();
    lastQueued.current = feed.length ? feed[feed.length - 1].n : 0;
    pump();
  }, []);
  const replayMissed = () => {
    const plan = missed?.replay; setMissed(null);
    if (!plan) return;
    full.current = true;
    put(clone(plan.base)); queue.current = plan.queue.slice();
    const feed = g.feed || [];
    lastQueued.current = feed.length ? feed[feed.length - 1].n : 0;
    pump();
  };
  // New events from the server: queue them.
  useEffect(() => {
    if (!dispRef.current) return;
    const fresh = (g.feed || []).filter((e) => e.n > lastQueued.current);
    if (!fresh.length) { if (!running.current && !queue.current.length) put(truth); return; }
    queue.current.push(...fresh); lastQueued.current = fresh[fresh.length - 1].n;
    pump();
  }, [g.seq]);

  // Every pause in an animation checks whether Skip was pressed in the meantime, and bails out of the rest of it.
  const SKIPPED = useRef(new Error('skipped')).current;
  const pace = useRef(1); // a long backlog plays at double speed
  const wait = (ms) => { const tok = skipTok.current; return sleep(ms * pace.current).then(() => { if (tok !== skipTok.current) throw SKIPPED; }); };
  const tap = () => { const tok = skipTok.current; return new Promise((r) => { waitTap.current = r; }).then(() => { waitTap.current = null; if (tok !== skipTok.current) throw SKIPPED; }); };
  function bump(seat, v2) { if (!v2) return; setBumps((b) => ({ ...b, [seat]: { v: v2, k: Math.random() } })); }
  function hop(seat) { setHops((h) => ({ ...h, [seat]: (h[seat] || 0) + 1 })); }

  async function pump() {
    if (running.current) return;
    running.current = true; setPlaying(true);
    while (queue.current.length) {
      const ev = queue.current.shift(), quick = !full.current && ev.n <= seen() && ev.k !== 'start';
      markSeen(ev.n); // marked as it starts, so walking out mid-animation costs at most this one event
      pace.current = queue.current.length > 12 ? 0.5 : 1;
      const tok = skipTok.current;
      try { await animate(ev, quick || queue.current.length > 40); } catch (e) { if (e !== SKIPPED) console.warn('hoedown playback', e); }
      if (tok !== skipTok.current) return; // Skip already put the board straight
    }
    full.current = false;
    running.current = false; setPlaying(false); setFx(null); setActor(null);
    put(truthRef.current);
  }
  const truthRef = useRef(truth); truthRef.current = truth;
  const vRef = useRef(v); vRef.current = v;
  const skip = () => { skipTok.current += 1; queue.current = []; waitTap.current?.(); setFx(null); put(truthRef.current); markSeen(g.seq); full.current = false; setMissed(null); running.current = false; setPlaying(false); setActor(null); };

  async function animate(ev, quick) {
    const d = clone(dispRef.current), name = (s) => people[s]?.name?.split(' ')[0] || 'Somebody';
    const ms = (n) => (quick ? Math.min(n, 60) : n);
    switch (ev.k) {
      case 'start':
        put(clone(ev.snap));
        if (quick) return;
        setFx({ t: 'intro', order: ev.order, rolls: ev.rolls }); sfx.drum();
        await wait(people.length * 750 + 2200);
        setFx({ t: 'banner', title: `${name(ev.order[0])} goes first`, sub: 'Find the Gold Buckle. Most buckles wins.' }); sfx.fanfare();
        await wait(2000); setFx(null); return;
      case 'item': {
        setActor(ev.seat);
        setFx({ t: 'banner', title: ITEMS[ev.item]?.name || 'Item', sub: `${name(ev.seat)} uses it`, icon: ITEM_ICON[ev.item], small: true }); sfx.whoosh();
        d.items[ev.seat] = d.items[ev.seat].filter((x, i, a) => i !== a.indexOf(ev.item));
        if (ev.item === 'lasso') { d.pos[ev.seat] = ev.to; d.pos[ev.target] = ev.from; hop(ev.seat); hop(ev.target); }
        if (ev.item === 'whistle') { d.pos[ev.seat] = ev.to; hop(ev.seat); }
        if (ev.item === 'trap') d.traps[ev.at] = ev.seat;
        put(d); await wait(ms(1300)); setFx(null); return;
      }
      case 'roll':
        setActor(ev.seat);
        if (!quick) { setFx({ t: 'dice', dice: ev.dice, rolling: true, seat: ev.seat, loaded: ev.loaded }); sfx.dice(); buzz(10); await wait(900); setFx({ t: 'dice', dice: ev.dice, rolling: false, seat: ev.seat }); sfx.thud(); await wait(650); }
        setFx(quick ? null : { t: 'dice-mini', total: ev.dice.reduce((a, b) => a + b, 0), seat: ev.seat });
        return;
      case 'step':
        d.pos[ev.seat] = ev.to; put(d); hop(ev.seat); setActor(ev.seat);
        if (!quick) { sfx.step(); setFx((f) => (f?.t === 'dice-mini' ? { ...f, total: ev.left } : f)); }
        await wait(ms(260)); return;
      case 'fork-pick': setActor(ev.seat); await wait(ms(150)); return;
      case 'gate-shut': if (!quick) { setFx({ t: 'banner', title: 'Bridge flooded', sub: `${name(ev.seat)} takes the east ford`, small: true }); await wait(1000); setFx((f) => (f?.t === 'banner' ? null : f)); } return;
      case 'ride': {
        setActor(ev.seat);
        const path = RIDES[ev.via] || [];
        if (!quick) { setFx({ t: 'banner', title: ev.via === 'rails' ? 'All aboard!' : 'Raft ride!', sub: `${name(ev.seat)} rides the ${ev.via === 'rails' ? 'minecart up the mine' : 'river downstream'}`, small: true }); sfx.whoosh(); }
        if (!quick) for (const pt of path) { d.at = { ...(d.at || {}), [ev.seat]: pt }; put(clone(d)); await wait(170); }
        if (d.at) delete d.at[ev.seat];
        d.pos[ev.seat] = ev.to; put(clone(d)); hop(ev.seat);
        await wait(ms(500)); setFx(null); return;
      }
      case 'hazard': {
        setActor(ev.seat);
        if (!quick) { setFx({ t: 'card', ev: { ...ev, hazard: true }, who: name(ev.seat), people }); sfx.bad(); buzz([30, 30, 30]); await wait(2600); }
        if (ev.delta) { d.nug[ev.seat] += ev.delta; bump(ev.seat, ev.delta); }
        if (ev.item) d.items[ev.seat] = d.items[ev.seat].filter((x, i, a) => i !== a.indexOf(ev.item));
        if (ev.bridge === false) d.gates = { ...(d.gates || {}), bridge: false };
        put(clone(d));
        if (ev.path) for (const p of ev.path) { d.pos[ev.seat] = p; put(clone(d)); hop(ev.seat); if (!quick) sfx.step(); await wait(ms(220)); }
        await wait(ms(500)); setFx(null); return;
      }
      case 'fork': await wait(ms(200)); return;
      case 'buckle-offer': await wait(ms(300)); return;
      case 'buckle-broke': setFx({ t: 'banner', title: 'Gold Buckle', sub: `${name(ev.seat)} can't afford it (${ev.price} nuggets)`, small: true }); await wait(ms(1200)); setFx(null); return;
      case 'buckle-pass': await wait(ms(200)); return;
      case 'buckle':
        d.nug[ev.seat] -= ev.price; d.buc[ev.seat] += 1; put(d); setActor(ev.seat);
        if (!quick) { setFx({ t: 'buckle', seat: ev.seat }); sfx.fanfare(); buzz([30, 40, 30, 40, 80]); await wait(2600); }
        d.bk = ev.next; put(clone(d));
        if (!quick) { setFx({ t: 'banner', title: 'The buckle moved', sub: 'Calhoun hid it somewhere else.', small: true }); await wait(1200); }
        setFx(null); return;
      case 'trap':
        d.nug[ev.seat] -= ev.amount; d.nug[ev.owner] += ev.amount; delete d.traps[ev.at]; put(d); bump(ev.seat, -ev.amount); bump(ev.owner, ev.amount);
        if (!quick) { setFx({ t: 'banner', title: 'Tumbleweed trap!', sub: `${name(ev.seat)} pays ${name(ev.owner)} ${ev.amount}`, small: true }); sfx.bad(); await wait(1300); setFx(null); }
        return;
      case 'land':
        setActor(ev.seat); setFx(null);
        if (ev.delta) { d.nug[ev.seat] += ev.delta; put(d); bump(ev.seat, ev.delta); if (!quick) { (ev.delta > 0 ? sfx.coin : sfx.bad)(); buzz(ev.delta > 0 ? 8 : [20, 20, 20]); } }
        await wait(ms(ev.kind === 'event' || ev.kind === 'lucky' || ev.kind === 'shop' ? 450 : 800)); return;
      case 'event': {
        setActor(ev.seat);
        if (!quick) { setFx({ t: 'card', ev, who: name(ev.seat), people }); sfx.drum(); await wait(2600); }
        if (ev.id === 'tumbleweed') for (const p of ev.path) { d.pos[ev.seat] = p; put(clone(d)); hop(ev.seat); if (!quick) sfx.step(); await wait(ms(220)); }
        if (ev.id === 'charity') { d.nug[ev.to] += ev.delta || 0; bump(ev.to, ev.delta); }
        else if (ev.delta) { d.nug[ev.seat] += ev.delta; bump(ev.seat, ev.delta); }
        if (ev.id === 'calhoun') for (const [s, got] of Object.entries(ev.from || {})) { d.nug[s] -= got; bump(Number(s), -got); }
        if (ev.id === 'stampede') for (const [s, m] of Object.entries(ev.moved || {})) { d.pos[s] = m.to; hop(Number(s)); }
        if (ev.id === 'heeshee' && ev.item) d.items[ev.seat] = d.items[ev.seat].filter((x, i, a) => i !== a.indexOf(ev.item));
        if (ev.id === 'buckle') d.bk = ev.next;
        if (ev.bridge === true) d.gates = { ...(d.gates || {}), bridge: true };
        put(clone(d)); if (!quick && (ev.delta || 0) !== 0) (ev.delta > 0 ? sfx.coin : sfx.bad)();
        await wait(ms(700)); setFx(null); return;
      }
      case 'wheel':
        setActor(ev.seat);
        if (!quick) { setFx({ t: 'wheel', slot: ev.slot, out: ev.out, item: ev.item, seat: ev.seat, who: name(ev.seat), spinning: true }); sfx.drum(); await wait(2700); setFx((f) => ({ ...f, spinning: false })); sfx.coin(); }
        if (ev.delta) { d.nug[ev.seat] += ev.delta; bump(ev.seat, ev.delta); }
        if (ev.item) d.items[ev.seat].push(ev.item);
        if (ev.with != null) { const a = d.nug[ev.seat]; d.nug[ev.seat] = d.nug[ev.with]; d.nug[ev.with] = a; }
        put(d); await wait(ms(1400)); setFx(null); return;
      case 'shop': await wait(ms(250)); return;
      case 'shop-skip': if (!quick) { setFx({ t: 'banner', title: 'General store', sub: ev.why === 'full' ? 'Saddlebag full' : 'Window shopping only', small: true }); await wait(1000); setFx(null); } return;
      case 'bought': d.nug[ev.seat] -= ev.price; d.items[ev.seat].push(ev.item); put(d); if (!quick) { setFx({ t: 'banner', title: `${name(ev.seat)} bought`, sub: ITEMS[ev.item]?.name, icon: ITEM_ICON[ev.item], small: true }); sfx.coin(); await wait(1100); setFx(null); } return;
      case 'shop-leave': return;
      case 'turn-end': {
        put(clone(ev.snap)); setFx(null);
        await wait(ms(350));
        const nxt = queue.current[0];
        if (!quick && nxt && (nxt.k === 'roll' || nxt.k === 'item')) { setActor(nxt.seat); setFx({ t: 'banner', title: `${name(nxt.seat)}'s turn`, small: true, seat: nxt.seat }); await wait(900); setFx(null); }
        return;
      }
      case 'minigame':
        put(clone(ev.snap)); setActor(null);
        if (!quick) { setFx({ t: 'mgintro', id: ev.id, mode: ev.mode, teams: ev.teams, people }); sfx.drum(); await wait(3600); setFx(null); }
        return;
      case 'mg-result':
        if (!quick || queue.current.length < 6) { setFx({ t: 'mgresult', r: ev, people, mySeat, bet: vRef.current.betResults?.find((b) => b.n === ev.round) }); sfx.win(); await tap(); setFx(null); }
        put(clone(ev.snap)); return;
      case 'last-call':
        if (!quick) { setFx({ t: 'banner', title: 'Last call', sub: `${ev.rounds} rounds left. Every space pays double.`, tone: 'hot' }); sfx.fanfare(); buzz([40, 60, 40]); await wait(2600); setFx(null); }
        return;
      case 'finale':
        put(clone(ev.snap));
        return;
      default: return;
    }
  }

  // ---- what you can do right now
  const idle = !playing && disp;
  const turnSeat = g.turnSeat, myTurn = g.phase === 'turn' && turnSeat === mySeat && mySeat >= 0;
  const pend = g.pending && g.pending.seat === mySeat ? g.pending : null;
  const deadlineLeft = v.deadline ? v.deadline - now : null;
  const [sheet, setSheet] = useState(null); // 'items' | 'menu' | 'loaded' | 'lasso'
  const [run, setRun] = useState(null); // an active mini game run {seed, id, n}
  const done = v.status === 'done' || v.status === 'settling' || v.status === 'abandoned';
  const focus = playing ? actor : (g.phase === 'turn' ? turnSeat : mySeat >= 0 ? mySeat : null);
  const show = disp || truth;

  // ---- live mini games: the lobby heartbeat, the synced start, and live scores while it runs
  const [live, setLive] = useState(v.live || null);
  useEffect(() => { setLive(v.live || null); }, [v.live?.n, v.live?.state, (v.live?.present || []).join(',')]);
  const myScored = g.mg && mySeat >= 0 && g.mg.played.includes(mySeat);
  const liveOn = !done && g.phase === 'minigame' && !!live && ['gathering', 'countdown', 'running'].includes(live.state) && mySeat >= 0 && (live.waitingOn || []).includes(mySeat) && !(myScored && live.state !== 'running');
  const tickRef = useRef(null), liveOnRef = useRef(false); liveOnRef.current = liveOn;
  const bye = useCallback(() => { try { const lg = getLegacy(); fetch(`/api/party/tables/${v.code}/here`, { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json', ...(lg?.token ? { authorization: `Bearer ${lg.token}` } : {}) }, body: JSON.stringify({ gone: true }) }); } catch { /* closing anyway */ } }, [v.code]);
  useEffect(() => {
    if (!liveOn) return undefined;
    let dead = false;
    const beat = async () => {
      try {
        const r = await api('POST', `/party/tables/${v.code}/here`, tickRef.current || {});
        if (dead) return; skew.current = r.now - Date.now(); setLive(r);
        if (!r.state || r.state === 'done' || r.state === 'async') load();
      } catch { /* next beat */ }
    };
    beat();
    const iv = setInterval(beat, live.state === 'running' ? 700 : 1500);
    const vis = () => { if (document.visibilityState === 'hidden') bye(); else beat(); };
    window.addEventListener('pagehide', bye); document.addEventListener('visibilitychange', vis);
    return () => { dead = true; clearInterval(iv); window.removeEventListener('pagehide', bye); document.removeEventListener('visibilitychange', vis); };
  }, [liveOn, live?.state]);
  useEffect(() => () => { if (liveOnRef.current) bye(); }, []); // leaving the page counts as leaving the lobby
  // Everyone's in: start the run in sync. Someone dropped during the countdown: back to the lobby.
  useEffect(() => {
    if (!live || !g.mg || myScored) return;
    if (!run && live.seed != null && (live.state === 'countdown' || (live.state === 'running' && Date.now() + skew.current < live.startAt + 10e3))) {
      sfx.fanfare(); buzz([30, 50, 30]);
      setRun({ seed: live.seed, id: g.mg.id, n: live.n, live: true, syncStart: live.startAt - skew.current });
    } else if (run?.live && live.state === 'gathering') { setRun(null); tickRef.current = null; sfx.bad(); }
  }, [live?.state, live?.seed, myScored]);

  // IT'S YOUR TURN! — once per turn, when the board hands you the dice
  const cutKey = myTurn && idle && !pend && !done ? `${g.round}:${turnSeat}` : null;
  const [cut, setCut] = useState(null), seenCut = useRef('');
  useEffect(() => { if (cutKey && seenCut.current !== cutKey) { seenCut.current = cutKey; setCut(cutKey); } }, [cutKey]);

  if (run) {
    const meP = { id: me.id, name: me.name, avatar: me.avatar, bug: people[mySeat]?.bug, pick: people[mySeat]?.pick, color: SEAT_COLORS[mySeat], hat: HATS[mySeat] };
    return (
      <div className="hd hd-dark">
        <Runner key={run.seed} id={run.id} seed={run.seed} me={meP} syncStart={run.syncStart} world={worldFor(g.mg, people, mySeat)}
          extra={{ kicker: run.live ? `Live · round ${run.n} · everyone at once` : `Round ${run.n} · ${MODE_LABEL[g.mg?.mode] || ''}`, tag: tagFor(g.mg, people, mySeat), note: run.restarts === 0 ? 'This is your fresh start. Leave again and the run counts as 0.' : null }}
          rivals={run.live ? people.map((p, i) => ({ seat: i, name: p.name.split(' ')[0], color: SEAT_COLORS[i], ...(live?.rivals?.[i] || {}) })).filter((x) => x.seat !== mySeat && (live?.waitingOn || []).includes(x.seat)) : null}
          onTick={run.live ? (score, progress) => { tickRef.current = { score, progress }; } : null}
          onDone={async (score) => { tickRef.current = { score, progress: 1 }; const x = await act('score', { n: run.n, score }); setRun(null); tickRef.current = null; if (x) { sfx.coin(); } }} />
      </div>
    );
  }

  return (
    <div className="hd hd-paper hd-playscreen" data-test="hd-game">
      <div className="hd-gamebar">
        <button className="hd-link" onClick={() => navigate('/party')} aria-label="Back">←</button>
        <div className="hd-round"><b>Round {Math.min(g.round, g.rounds)}</b><span>/{g.rounds}</span>{g.lastCall && !done && <i className="hd-hot">Last call</i>}</div>
        <Countdown v={v} g={g} people={people} mySeat={mySeat} left={deadlineLeft} done={done} />
        <button className={`hd-iconbtn hd-overview ${overview ? 'on' : ''}`} onClick={() => setOverview(!overview)} aria-pressed={overview} data-test="hd-overview"><span aria-hidden="true">⌖</span> Whole map</button>
        <Mute />
      </div>
      <div className="hd-stagewrap">
        <Board disp={show} people={people} focus={focus} overview={overview} activeSeat={playing ? actor : turnSeat} hops={hops} bumps={bumps}
          highlight={null}>
          {idle && pend?.kind === 'fork' && pend.options.map((to, i) => (
            <button key={to} className="hd-forkarrow" style={{ transform: `translate(${SPACES[to].x}px, ${SPACES[to].y}px)` }} onClick={() => { sfx.tap(); act('decide', { choice: to }); }} disabled={busy} data-test="hd-fork">
              <span>{forkName(to)}</span>
            </button>
          ))}
        </Board>
        {/* overlays */}
        {fx?.t === 'intro' && <Intro people={people} order={fx.order} rolls={fx.rolls} />}
        {fx?.t === 'banner' && <Banner {...fx} />}
        {(fx?.t === 'dice') && <Dice dice={fx.dice} rolling={fx.rolling} color={SEAT_COLORS[fx.seat]} />}
        {fx?.t === 'dice-mini' && <div className="hd-steps-left" style={{ '--c': SEAT_COLORS[fx.seat] }}>{fx.total}</div>}
        {fx?.t === 'card' && <EventCard ev={fx.ev} who={fx.who} people={people} />}
        {fx?.t === 'wheel' && <Wheel {...fx} />}
        {fx?.t === 'buckle' && <BuckleParty person={people[fx.seat]} />}
        {fx?.t === 'mgintro' && <MgIntro id={fx.id} mode={fx.mode} teams={fx.teams} people={people} />}
        {fx?.t === 'mgresult' && <MgResults r={fx.r} people={people} mySeat={mySeat} bet={fx.bet} onNext={() => waitTap.current?.()} />}
        {playing && fx?.t !== 'mgresult' && <button className="hd-skip" onClick={skip} data-test="hd-skip">Skip ▸▸</button>}
      </div>
      <Strip people={people} disp={show} turnSeat={playing ? actor : turnSeat} mySeat={mySeat} />
      {/* controls */}
      {missed && !playing && (
        <Sheet title="While you were out" kicker={`${missed.missed} thing${missed.missed === 1 ? '' : 's'} happened`} data-test="hd-missed">
          <p className="hd-sheet-line">The board is where it stands. Watch what you missed, or get on with it.</p>
          <div className="hd-row">
            {missed.replay && <button className="hd-btn hd-gold" onClick={replayMissed} data-test="hd-replay">Watch it</button>}
            <button className="hd-btn hd-ghost" onClick={() => setMissed(null)} data-test="hd-missed-ok">Get on with it</button>
          </div>
        </Sheet>
      )}
      {idle && !done && <Controls v={v} g={g} people={people} mySeat={mySeat} myTurn={myTurn} pend={pend} busy={busy} act={act} disp={show} setSheet={setSheet} sheet={sheet} live={live} skew={skew}
        startRun={async () => { const r = await act('play', { n: g.mg.n }); if (r?.forfeit) { await load(); return; } if (r?.seed != null) setRun({ seed: r.seed, id: r.id, n: r.n, restarts: r.restarts }); }} />}
      {idle && done && <Finale v={v} g={g} people={people} mySeat={mySeat} />}
      {err && <p className="hd-toast" role="alert">{err}</p>}
      {cut && <TurnCutIn person={{ ...people[mySeat], hatColor: people[mySeat]?.hat }} onDone={() => setCut(null)} />}
      <Wipe k={fx?.t === 'mgintro' || fx?.t === 'mgresult' || fx?.t === 'buckle' ? fx.t : done ? 'done' : 'board'} />
    </div>
  );
}

function Countdown({ v, g, people, mySeat, left: ms, done }) {
  if (done) return <div className="hd-count-pill done">{v.status === 'abandoned' ? 'Abandoned' : 'Final'}</div>;
  let who = '';
  if (g.phase === 'turn') who = g.turnSeat === mySeat ? 'Your move' : `${people[g.turnSeat]?.name?.split(' ')[0]}'s move`;
  else if (g.phase === 'minigame') { const waiting = people.filter((p, i) => !p.left && !p.bot && !g.mg.played.includes(i)).length; who = g.mg.played.includes(mySeat) || mySeat < 0 ? `Waiting on ${waiting}` : 'Your run'; }
  const low = ms != null && ms < 4 * 3600e3;
  return <div className={`hd-count-pill ${low ? 'low' : ''} ${g.phase === 'turn' && g.turnSeat === mySeat || (g.phase === 'minigame' && !g.mg.played.includes(mySeat)) ? 'mine' : ''}`} data-test="hd-countdown" title="Each move gets 24 hours"><span>{who}</span><b>{left(ms)}</b></div>;
}

function Strip({ people, disp, turnSeat, mySeat }) {
  return (
    <div className="hd-strip" data-test="hd-strip">
      {people.map((p, i) => (
        <div key={i} className={`hd-chip ${turnSeat === i ? 'on' : ''} ${p.left ? 'gone' : ''}`} style={{ '--c': SEAT_COLORS[i] }}>
          <Head person={p} size={30} hat={p.hat} />
          <div className="hd-chip-txt">
            <b>{i === mySeat ? 'You' : p.name.split(' ')[0]}</b>
            <span><i className="hd-ico-buckle" />{disp.buc[i] ?? 0}<i className="hd-ico-nug" />{disp.nug[i] ?? 0}</span>
          </div>
          {p.away && !p.left && <em className="hd-chip-tag">auto</em>}
          {p.left && <em className="hd-chip-tag">left</em>}
        </div>
      ))}
    </div>
  );
}

function Controls({ v, g, people, mySeat, myTurn, pend, busy, act, disp, setSheet, sheet, startRun, live, skew }) {
  const me = mySeat >= 0 ? g.players[mySeat] : null;
  const [loadedN, setLoadedN] = useState(6);
  if (g.phase === 'turn') {
    if (!myTurn) return <div className="hd-dock quiet"><p><b>{people[g.turnSeat]?.name}</b> is up. You'll get an alert when it's your move.</p></div>;
    if (pend?.kind === 'buckle') return (
      <Sheet title="The Gold Buckle" kicker="Calhoun's got it" art={<img src={calhounSrc('hat-tip')} alt="" className="hd-sheet-cal" />} data-test="hd-buckle-offer">
        <p className="hd-sheet-line">Buy it for <b>{pend.price} nuggets</b>? You have {me.nuggets}. Buckles decide the winner.</p>
        <div className="hd-row"><button className="hd-btn hd-gold" disabled={busy} onClick={() => act('decide', { choice: true })} data-test="hd-buy-buckle">Buy the buckle</button><button className="hd-btn hd-ghost" disabled={busy} onClick={() => act('decide', { choice: false })}>Walk on</button></div>
      </Sheet>
    );
    if (pend?.kind === 'shop') return (
      <Sheet title="General Store" kicker={`${me.nuggets} nuggets · bag ${me.items.length}/3`} data-test="hd-shop">
        <div className="hd-shop">
          {pend.offers.map((o) => { const it = ITEMS[o], cant = it.price > me.nuggets; return (
            <button key={o} className="hd-shop-item" disabled={busy || cant} onClick={() => { sfx.coin(); act('decide', { choice: o }); }} data-test="hd-shop-item">
              <span className="hd-shop-ico">{ITEM_ICON[o]}</span><b>{it.name}</b><small>{it.desc}</small><em>{it.price}</em>
            </button>); })}
        </div>
        <button className="hd-btn hd-ghost hd-wide" disabled={busy} onClick={() => act('decide', { choice: null })}>Just looking</button>
      </Sheet>
    );
    if (pend?.kind === 'fork') return <div className="hd-dock" data-test="hd-fork-dock"><p className="hd-dock-ask">Fork in the trail. Which way, partner?</p><div className="hd-row">{pend.options.map((to) => <button key={to} className="hd-btn" disabled={busy} onClick={() => act('decide', { choice: to })}>{forkName(to)}</button>)}</div></div>;
    if (g.turn?.rolled) return <div className="hd-dock quiet"><p>…</p></div>;
    const used = g.turn?.used;
    return (
      <div className="hd-dock" data-test="hd-dock">
        {sheet === 'items' && <div className="hd-bag" data-test="hd-bag">
          {me.items.length === 0 && <p className="hd-fine">Your saddlebag is empty. Land on a store space to shop.</p>}
          {me.items.map((it, i) => (
            <button key={`${it}${i}`} className="hd-bag-item" disabled={busy || !!used} onClick={() => { if (it === 'loaded') setSheet('loaded'); else if (it === 'lasso') setSheet('lasso'); else { act('item', { item: it }); setSheet(null); } }}>
              <span>{ITEM_ICON[it]}</span><b>{ITEMS[it].name}</b><small>{ITEMS[it].desc}</small>
            </button>
          ))}
        </div>}
        {sheet === 'loaded' && <div className="hd-bag"><p className="hd-dock-ask">Loaded Die: pick your roll</p><div className="hd-pips">{[1, 2, 3, 4, 5, 6].map((n) => <button key={n} className={loadedN === n ? 'on' : ''} onClick={() => setLoadedN(n)}>{n}</button>)}</div><button className="hd-btn hd-primary hd-wide" onClick={() => { act('item', { item: 'loaded', arg: loadedN }); setSheet(null); }}>Load it</button></div>}
        {sheet === 'lasso' && <div className="hd-bag"><p className="hd-dock-ask">Lasso: swap places with</p><div className="hd-row hd-wrap">{people.map((p, i) => i !== mySeat && <button key={i} className="hd-btn" onClick={() => { act('item', { item: 'lasso', arg: i }); setSheet(null); }}><Head person={p} size={22} hat={p.hat} /> {p.name.split(' ')[0]}</button>)}</div></div>}
        <div className="hd-dock-main">
          <button className="hd-bagbtn" onClick={() => setSheet(sheet ? null : 'items')} disabled={!!used} data-test="hd-items">
            <span>🎒</span><b>{me.items.length}</b>
          </button>
          <button className="hd-roll" disabled={busy} onClick={() => { sfx.dice(); buzz(15); setSheet(null); act('roll'); }} data-test="hd-roll">
            <span className="hd-roll-die"><i /><i /><i /><i /><i /></span>
            <span><b>Roll</b><small>{used === 'dice2' ? 'two dice' : used === 'loaded' ? `loaded: ${g.turn.fixed}` : used ? ITEMS[used].name : 'one die'}</small></span>
          </button>
        </div>
      </div>
    );
  }
  if (g.phase === 'minigame' && g.mg) return <MgDock v={v} g={g} people={people} mySeat={mySeat} busy={busy} act={act} startRun={startRun} live={live} skew={skew} />;
  return null;
}

/** Who this round's mini game puts on screen, and which side you're on (birthday kid, Connor, Breiden's guitar). */
export function worldFor(mg, people, mySeat) {
  if (!mg) return null;
  const ppl = people.map((p, i) => ({ id: p.id, name: String(p.name || '').split(' ')[0], avatar: p.avatar, bug: p.bug, pick: p.pick, color: SEAT_COLORS[i], hat: HATS[i], seat: i, me: i === mySeat, bot: !!p.bot }));
  const w = { people: ppl };
  if (mg.id === 'spank') { w.role = mySeat === mg.bday ? 'kid' : 'chaser'; w.kid = mg.bday; }
  if (mg.id === 'holly') w.breiden = mg.breiden != null && mg.breiden === mySeat;
  if (mg.id === 'keetch') { w.role = mg.connor != null && mySeat === mg.connor ? 'connor' : 'posse'; w.boss = mg.connor != null ? ppl[mg.connor] : { ...(mg.boss || {}), name: 'Connor', color: '#7b4a8f', hat: '#1d130c', seat: -1 }; }
  if (mg.id === 'vespa') {
    // 2v2: your Vespa mate is the other seat on your team (first seat drives, second rides the sidecar); alone, a CPU sidecar
    w.role = mg.vroles?.[mySeat] || 'driver';
    const team = (mg.teams || []).find((t) => t.includes(mySeat)) || [];
    const mate = team.length === 2 ? team.find((s) => s !== mySeat) : null;
    w.partner = mate != null ? ppl[mate] : null;
  }
  return w;
}
function tagFor(mg, people, mySeat) {
  if (!mg) return null;
  const first = (s) => String(people[s]?.name || 'Somebody').split(' ')[0];
  if (mg.id === 'spank') return mySeat === mg.bday ? "It's your birthday. They have paddles. Run." : `It's ${first(mg.bday)}'s birthday. You have a paddle.`;
  if (mg.id === 'holly' && mg.breiden === mySeat) return 'Somebody left a guitar up in the rafters…';
  if (mg.id === 'keetch') return mg.connor === mySeat ? 'Everybody vs you. You are enormous.' : 'Everybody vs Connor. Connor is enormous.';
  return null;
}

function MgDock({ v, g, people, mySeat, busy, act, startRun, live, skew }) {
  const mg = g.mg, m = MG[mg.id], played = mg.played.includes(mySeat), started = mg.started.includes(mySeat);
  const lobby = live && ['gathering', 'countdown', 'running'].includes(live.state);
  const [pick, setPick] = useState(null), [amt, setAmt] = useState(v.betSizes?.[0] || 10), [open, setOpen] = useState(false);
  const humans = people.filter((p) => !p.bot).length;
  const betsOn = v.settings.bets && humans >= 2 && mySeat >= 0;
  const picks = mg.picks || mg.teams.map((t) => ({ seats: t, label: t.map((s) => people[s].name.split(' ')[0]).join(' & ') }));
  const label = (i) => mg.mode === 'ffa' ? String(picks[i]?.label || '').split(' ')[0] : picks[i]?.label || '';
  const bossP = mg.connor != null ? people[mg.connor] : mg.boss ? { ...mg.boss, name: 'Connor', hat: '#1d130c' } : null;
  const pickHeads = (pk) => pk.boss && bossP ? [<Head key="boss" person={bossP} size={26} hat="#1d130c" />] : pk.seats.map((s) => <Head key={s} person={people[s]} size={26} hat={people[s].hat} />);
  const waiting = people.map((p, i) => ({ p, i })).filter(({ p, i }) => !p.left && !mg.played.includes(i));
  return (
    <div className="hd-mgdock" data-test="hd-mgdock">
      <div className="hd-mg-head">
        <GameArt id={mg.id} />
        <div>
          <p className="hd-kicker">{m.live ? (live?.state === 'async' ? 'Play anytime' : 'Live') : 'Mini game'} · {MODE_LABEL[mg.mode]}</p>
          <h3>{m.name}</h3>
          <p className="hd-mg-tag">{m.tag}</p>
        </div>
      </div>
      {mg.mode === 'boss' && <div className="hd-teams">
        <div className="hd-team">{mg.teams[0].map((s) => <Head key={s} person={people[s]} size={22} hat={people[s].hat} />)}<span>The posse</span></div>
        <div className="hd-team hd-team-boss">{bossP && <Head person={bossP} size={30} hat="#1d130c" />}<span>Connor{mg.bossCpu ? ' (CPU boss)' : ''}</span></div>
      </div>}
      {mg.odds && <p className="hd-odds" data-test="hd-odds"><b>Odds:</b> {mg.odds.note}</p>}
      {mg.noBets && betsOn && <p className="hd-nobets" data-test="hd-nobets">No bets on this one.</p>}
      {mg.mode !== 'ffa' && mg.mode !== 'boss' && <div className="hd-teams">{mg.teams.map((t, i) => <div key={i} className="hd-team">{t.map((s) => <Head key={s} person={people[s]} size={22} hat={people[s].hat} />)}<span>{i === 0 ? 'Team A' : 'Team B'}</span></div>)}</div>}
      {betsOn && !mg.noBets && !played && !started && !(lobby && live.state !== 'gathering') && (mg.bets?.mine ? (
        <div className="hd-betslip placed" data-test="hd-bet-placed"><span>Your side bet</span><b>{money(mg.bets.mine.amount)} on {label(mg.bets.mine.pick)}</b><small>Pool {money(mg.bets.total)}</small></div>
      ) : open ? (
        <div className="hd-betslip" data-test="hd-betslip">
          <p className="hd-dock-ask">Back a winner <small>Pool {money(mg.bets?.total || 0)} · winners split it</small></p>
          <div className="hd-bet-picks">{picks.map((pk, i) => (
            <button key={i} className={pick === i ? 'on' : ''} onClick={() => setPick(i)}>
              <span className="hd-bet-heads">{pickHeads(pk)}</span>
              <b>{label(i)}</b><small>{money(mg.bets?.byPick?.[i] || 0)} on</small>
            </button>))}</div>
          <div className="hd-chips">{v.betSizes.map((b) => <button key={b} className={amt === b ? 'on' : ''} onClick={() => setAmt(b)}>{money(b)}</button>)}</div>
          <div className="hd-row"><button className="hd-btn hd-ghost" onClick={() => setOpen(false)}>No bet</button><button className="hd-btn hd-gold" disabled={busy || pick == null || amt > (v.bankroll ?? 0)} onClick={() => act('bet', { pick, amount: amt }).then((x) => x && sfx.coin())} data-test="hd-place-bet">Bet {money(amt)}</button></div>
          <p className="hd-fine">Play money from your bank. Bets close when you start your run. If nobody backed the winner, every bet comes back.</p>
        </div>
      ) : <button className="hd-betbtn" onClick={() => setOpen(true)} data-test="hd-open-bet"><span>Side bet</span><b>Back a winner</b><small>Pool {money(mg.bets?.total || 0)}</small></button>)}
      {lobby && <LiveLobby live={live} people={people} mySeat={mySeat} skew={skew} played={played} />}
      {live?.state === 'async' && <p className="hd-fallback">Not everyone made the live lobby in 48 hours, so this one is play-anytime now.</p>}
      {mySeat >= 0 && !played && !lobby && <button className="hd-btn hd-primary hd-wide hd-play" disabled={busy} onClick={startRun} data-test="hd-play">{started ? 'Resume your run' : 'Play your run'}</button>}
      {played && !lobby && <div className="hd-waiting"><p>Your score: <b>{(mg.myScore ?? 0).toLocaleString()}</b></p><p className="hd-fine">Scores stay hidden until everyone plays. {waiting.length ? `Waiting on ${waiting.map(({ p }) => p.name.split(' ')[0]).join(', ')}.` : ''}</p></div>}
    </div>
  );
}

/** The live lobby: who's here (live), how long it stays open, and what happens if the table never gathers. */
function LiveLobby({ live, people, mySeat, skew, played }) {
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(iv); }, []);
  const now = Date.now() + skew.current, who = live.waitingOn || [], here = new Set(live.present || []);
  const starting = live.state === 'countdown', running = live.state === 'running';
  return (
    <div className={`hd-lobby-live ${starting ? 'go' : ''}`} data-test="hd-live-lobby" data-state={live.state}>
      <div className="hd-live-head">
        <span className="hd-live-dot" />
        <b>{running ? (played ? 'Live run in progress' : 'Live run') : starting ? `Everyone's in. Starting in ${Math.max(0, Math.ceil((live.startAt - now) / 1000))}` : `Live lobby · ${here.size} of ${who.length} here`}</b>
      </div>
      <div className="hd-live-seats">
        {who.map((i) => {
          const p = people[i], on = here.has(i) || starting || running, r = live.rivals?.[i];
          return (
            <div key={i} className={`hd-live-seat ${on ? 'on' : ''}`} style={{ '--c': SEAT_COLORS[i] }}>
              <Head person={p} size={34} hat={p.hat} />
              <span>{i === mySeat ? 'You' : p.name.split(' ')[0]}</span>
              <small>{running && r ? r.score.toLocaleString() : on ? 'here' : 'away'}</small>
            </div>
          );
        })}
        {people.map((p, i) => (p.bot ? <div key={`b${i}`} className="hd-live-seat on cpu" style={{ '--c': SEAT_COLORS[i] }}><Head person={p} size={34} hat={p.hat} /><span>{p.name.split(' ')[0]}</span><small>CPU</small></div> : null))}
      </div>
      {!starting && !running && <p className="hd-fine">Everyone plays at the same moment. It starts by itself as soon as the whole table is here, so keep this open. Lobby closes in {left(live.until - now)}; after that it turns into a play-anytime run.</p>}
      {running && played && <p className="hd-fine">Scores show when everyone finishes.</p>}
    </div>
  );
}
