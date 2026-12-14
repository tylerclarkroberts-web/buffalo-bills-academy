// The ring as a list of friends, not bugs: whatever someone sent you sits first in gold, then open bouts, then the people
// you are waiting on, then everyone else. A tap on a friend opens a Grudge Match against them, with a switch to call out
// one bug of theirs instead; Anyone posts a bout; Lately is what was fought. The tale of the tape (both bugs, the line,
// the money, one big button) is unchanged. The server still checks and decides everything; ringModel.js arranges what
// GET /api/barn sent.
import React, { useEffect, useRef, useState } from 'react';
import { money } from '../util.js';
import { api } from '../api.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { TYPES, typeOf } from '../../../server/engine/bug-types.js';
import { drawBug } from './sprite.js';
import { TypeChip } from './BugCard.jsx';
import { navigate } from '../App.jsx';
import { fightersOf, pickMine, opponents, incoming, people, grudgeLine, lastTime, rotLine, stakeChips, openingStake, cleanStake, stakeCap, termsFor, blocker, edgeNote, pct } from './ringModel.js';
import PlayerChallenge from './PlayerChallenge.jsx';
import { Bust as Face } from '../avatar/Bust.jsx';
import './ring-start.css';

const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`; };
const HEESHEE_NO_BATTLE = "You can't battle a bug, your bug is lost.";
const TITLE = { bout: 'Open bout', accept: 'You were called out', call: 'Call out', post: 'Post a bout', squad: 'Grudge Match', 'squad-accept': 'Grudge Match' };

/** A bug, big, for the tale of the tape. Idles unless motion is reduced; the far corner faces in. */
export function Portrait({ bug, flip, reduced, Thumb }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, kind = bug && BY_ID[bug.species]; if (!c || !kind) return undefined;
    let id = 0;
    const draw = (t) => {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
      drawBug(x, kind, { w: W, h: H, t, still: reduced, flip, fill: 0.9, style: bug.style, level: bug.level });
      if (!reduced) id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [bug?.species, bug?.level, flip, reduced, JSON.stringify(bug?.style || null)]);
  if (!bug || !BY_ID[bug.species]) return <div className="rs-portrait rs-anyone" aria-hidden="true">?</div>;
  if (bug.species === 'steeze') return <div className="rs-portrait"><Thumb bug={bug} /></div>;
  return <canvas ref={ref} className="rs-portrait" aria-hidden="true" />;
}

/** The page never moves: any focus, keyboard or sheet change that scrolled the window puts it back at the top. */
export function settleScreen() {
  const el = document.activeElement;
  if (el && el !== document.body && typeof el.blur === 'function' && el.matches?.('input, textarea, select, [contenteditable]')) el.blur();
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
}
const coarse = () => !!window.matchMedia?.('(pointer: coarse)').matches;

const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'done'];
/** "Other": a stake typed on buttons in the page, so a phone never opens its own keyboard (which shoved the whole screen up). */
export function StakePad({ value, onChange, onDone, step }) {
  const press = (k) => {
    if (k === 'done') return onDone();
    if (k === 'back') return onChange(value.slice(0, -1));
    if (value.length >= 5) return undefined;
    onChange(value === '0' ? k : value + k);
  };
  return <div className="rs-pad" role="group" aria-label="Type your stake" data-test="stake-pad">
    <div className="rs-pad-show num" role="status" aria-live="polite" data-test="stake-typed">{value ? money(Number(value)) : <span className="muted">$0</span>}<small className="muted">steps of {money(step)}</small></div>
    {PAD.map((k) => <button key={k} type="button" className={`rs-key${k === 'done' ? ' done' : ''}`} onClick={() => press(k)} data-test={`pad-${k}`} aria-label={k === 'back' ? 'Delete' : k === 'done' ? 'Done' : k}>{k === 'back' ? '⌫' : k === 'done' ? 'Done' : k}</button>)}
  </div>;
}

/** One corner of the tape: name, owner, type and level, record. */
function Corner({ bug, owner, side, reduced, Thumb }) {
  const rec = bug?.record;
  const atk = +(Number(bug?.gearBonus || 0) * 100).toFixed(1), def = +(Number(bug?.defenseBonus || 0) * 100).toFixed(1);
  const pctHp = bug?.maxHp ? Math.max(0, Math.min(100, bug.fainted ? 0 : (bug.health ?? Math.round((bug.hp / bug.maxHp) * 100)))) : 100;
  return <div className={`rs-corner-card ${side}`} data-test={`matchup-${side}`}>
    <Portrait bug={bug} flip={side === 'them'} reduced={reduced} Thumb={Thumb} />
    <b className="rs-name">{bug ? bug.name : 'Anyone'}</b>
    <span className="rs-owner small">{owner}</span>
    {bug && <span className="rs-meta small">{TYPES[typeOf(bug.species)] && <TypeChip type={typeOf(bug.species)} small />} <span className="num">Lv {bug.level}</span>{rec ? <span className="num muted"> · {rec.w}–{rec.l}</span> : null}</span>}
    {bug?.maxHp > 0 && (
      <span className="rs-hp small num" data-test={`matchup-hp-${side}`}>
        <span className={`rs-hp-bar${bug.fainted || pctHp <= 25 ? ' low' : pctHp <= 50 ? ' mid' : ''}`} aria-hidden="true"><i style={{ width: `${pctHp}%` }} /></span>
        {bug.fainted ? `0/${bug.maxHp} HP` : `${bug.hp}/${bug.maxHp} HP`}
      </span>
    )}
    {side === 'you' && bug && (atk > 0 || def > 0 || bug.lunch) && (
      <span className="rs-kit small num" data-test="matchup-kit">
        {atk > 0 ? `⚔️+${atk}%` : null}
        {def > 0 ? `${atk > 0 ? ' · ' : ''}🛡️-${def}%` : null}
        {bug.lunch ? `${atk > 0 || def > 0 ? ' · ' : ''}🍱+${bug.lunch.heal}% HP` : null}
      </span>
    )}
  </div>;
}

/** The line between two bugs as a tug-of-war bar: your share on the left. */
function Line({ win, note }) {
  if (win == null) return <p className="rs-line-none small muted" data-test="matchup-odds">{note}</p>;
  const you = pct(win);
  return <div className="rs-line" data-test="matchup-odds" role="img" aria-label={`Your chance ${you}%, theirs ${100 - you}%${note ? `. ${note}` : ''}`}>
    <div className="rs-line-nums"><b className="num">{you}%</b><span className="small">{note || (you >= 45 && you <= 55 ? 'Close fight' : you > 55 ? 'You are favoured' : you >= 25 ? 'Underdog' : 'Long shot')}</span><b className="num">{100 - you}%</b></div>
    <div className="rs-line-bar" aria-hidden="true"><i style={{ '--w': `${you}%` }} /></div>
  </div>;
}

/**
 * The odds for the picked bug against one friend's bugs (`owner`), asked for only while that is on screen: each is 400
 * simulated fights on the server, so they are not part of the Barn's poll. Asked again when the bug or their bugs
 * change, and every 30 s in sight.
 */
function useOdds(mine, roster, owner) {
  const [odds, setOdds] = useState(null);
  const field = (roster || []).filter((r) => !owner || r.ownerId === owner).map((r) => `${r.ownerId}:${r.id}:${r.level}:${r.fainted ? 0 : Math.round((r.health ?? 100) / 5)}`).join();
  const me = mine ? `${mine.id}:${mine.level}:${Math.round((mine.health ?? 100) / 5)}` : '';
  useEffect(() => {
    if (!mine) { setOdds(null); return undefined; }
    let live = true;
    const ask = () => { if (!document.hidden) api('GET', `/barn/odds?bug=${encodeURIComponent(mine.id)}${owner ? `&owner=${encodeURIComponent(owner)}` : ''}`).then((o) => { if (live) setOdds(o); }).catch(() => {}); };
    ask();
    const id = setInterval(ask, 30000);
    document.addEventListener('visibilitychange', ask);
    return () => { live = false; clearInterval(id); document.removeEventListener('visibilitychange', ask); };
  }, [me, field, owner]); // eslint-disable-line react-hooks/exhaustive-deps
  return odds;
}
const TAG = { called: 'Called you out', now: 'Fights now', waiting: 'Waiting', ring: 'In the ring' };
const BUST = ['#ff9f6b', '#7fd6c2', '#c7a6ff', '#ffd75a', '#9cc4ff', '#ff8fb3', '#b8e6a0', '#f2c65a'];
const bustColor = (name = '') => BUST[[...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % BUST.length];

/** A friend's face, as on the leaderboard; the first letter of their name on a colour of its own when there is none. */
function Bust({ id, name, avatar, size = 48 }) {
  if (avatar) return <span className="rs-bust face" aria-hidden="true"><Face id={id} avatar={avatar} size={size} still /></span>;
  return <span className="rs-bust" style={{ background: bustColor(name) }} aria-hidden="true">{(name || '?').slice(0, 1).toUpperCase()}</span>;
}

/** For whoever let a Grudge Match rot. */
function Chicken() {
  return <svg className="rs-chicken" width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true"><rect x="3" y="0" width="2" height="1" fill="#e3324b" /><rect x="2" y="1" width="4" height="3" fill="#fbf4ea" /><rect x="6" y="2" width="2" height="1" fill="#f2c65a" /><rect x="4" y="2" width="1" height="1" fill="#1a0e06" /><rect x="1" y="4" width="6" height="3" fill="#fbf4ea" /><rect x="2" y="7" width="1" height="2" fill="#f2c65a" /><rect x="5" y="7" width="1" height="2" fill="#f2c65a" /></svg>;
}

/** Next to a friend's name: how many bugs they keep, their best level, their record against people. */
function Stats({ stats }) {
  if (!stats?.bugs) return null;
  const rec = stats.rec;
  return <small className="num rs-stats" data-test="person-stats"><span>{stats.bugs} {stats.bugs === 1 ? 'bug' : 'bugs'}</span> · <span>top Lv {stats.top}</span>{rec && <> · <span>{rec.w}W {rec.l}L{rec.d ? ` ${rec.d}D` : ''}</span></>}</small>;
}

/** The top of a friend's sheet: who, what they bring, and the last word between you. */
function PersonHead({ id, name, avatar, stats, line }) {
  return <div className="rs-head" data-test="person-head"><Bust id={id} name={name} avatar={avatar} size={52} /><span><b>{name}</b><Stats stats={stats} />{line && <small className="rs-head-line">{line}</small>}</span></div>;
}

/** The ring. `go` handlers resolve true once the server took it. `onFight` plays the FIGHT moment. */
export default function Ring({ b, meId, now, busy, unsaved, reduced, Thumb, post, join, cancel, call, accept, drop, callPlayer, acceptPlayer, dropPlayer, startGrudge, onGrudgeStarted, watch, onFight }) {
  const fighters = fightersOf(b), [withId, setWithId] = useState(null);
  const mine = pickMine(fighters, withId);
  const [step, setStep] = useState(null), [stamp, setStamp] = useState(''), [lead, setLead] = useState(null), [allFights, setAllFights] = useState(false);
  const [stakeRaw, setStakeRaw] = useState(null), [other, setOther] = useState(false);
  // Odds are 400 simulated fights a pair: asked for only while you are looking at one-bug fights.
  const pricing = (step?.kind === 'person' && step.mode === 'one') || step?.kind === 'call';
  const pricingOwner = step?.kind === 'person' ? step.to : step?.kind === 'call' ? step.key.split(':')[1] : null;
  const odds = useOdds(pricing ? mine : null, b.roster, pricingOwner);
  const rows = opponents({ b, meId, mine, odds }), calls = incoming(b), list = people(b, meId);
  const squadCalls = b.playerChallenges?.incoming || [];
  const lost = (b.stable?.bugs || []).some((bug) => bug.heesheeHeld);
  const sheet = useRef(null), opener = useRef(null);
  const ago = (at) => { const m = Math.floor((now - at) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
  const nameOf = (id) => list.find((p) => p.id === id)?.name || b.roster.find((bug) => bug.ownerId === id)?.owner || 'Someone';
  const rival = (id) => b.rivals?.[id] || {};
  const lineOf = (id) => rotLine(rival(id).rot) || grudgeLine(rival(id).h2h, ago, now);
  const headOf = (id, name) => { const told = lastTime(rival(id).h2h, name, ago); return `${grudgeLine(rival(id).h2h, ago, now, { recent: !told })} ${told}`.trim(); }; // the sheet names the bugs instead

  // The open step, looked up fresh every poll so odds and stakes stay current. A listing that vanished closes it.
  const row = step && (step.kind === 'bout' || step.kind === 'call') ? rows.find((r) => r.key === step.key) : null;
  const challenge = step?.kind === 'accept' ? calls.find((c) => c.id === step.id) : null;
  const squadCall = step?.kind === 'squad-accept' ? squadCalls.find((c) => c.id === step.id) : null;
  const gone = step && !stamp && ((step.kind === 'bout' || step.kind === 'call') ? !row : step.kind === 'accept' ? !challenge : step.kind === 'squad-accept' ? !squadCall : false);
  useEffect(() => { if (gone) setStep(step.back || null); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (next, from) => { if (from) opener.current = from; setStep(next); setStakeRaw(null); setOther(false); setStamp(''); };
  const close = () => {
    settleScreen(); setStamp(''); setOther(false);
    if (step?.back) { setStep(step.back); return; } // a bug picked from a friend's sheet goes back to that sheet
    setStep(null); setLead(null);
    requestAnimationFrame(() => { if (!coarse()) opener.current?.focus?.({ preventScroll: true }); settleScreen(); });
  };
  useEffect(() => {
    if (!step) return undefined;
    // Keyboard users land on the big button; on a phone nothing takes focus, so nothing can pull the screen.
    if (!coarse()) sheet.current?.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [step?.kind, step?.key, step?.id, step?.to, step?.mode]); // eslint-disable-line react-hooks/exhaustive-deps
  // While a sheet is up the page underneath is locked, and anything that scrolls the window (a stray keyboard,
  // iOS focus nudges, the visual viewport moving) is put straight back.
  useEffect(() => {
    if (!step) return undefined;
    const root = document.documentElement; root.classList.add('rs-lock'); settleScreen();
    const vv = window.visualViewport, back = () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); };
    window.addEventListener('scroll', back, { passive: true }); vv?.addEventListener('resize', back); vv?.addEventListener('scroll', back);
    return () => { root.classList.remove('rs-lock'); window.removeEventListener('scroll', back); vv?.removeEventListener('resize', back); vv?.removeEventListener('scroll', back); settleScreen(); };
  }, [!!step]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Grudge Match" on a bug's card lands here with that bug walking in first: pick who it fights.
  useEffect(() => { if (startGrudge) { setLead(startGrudge); setWithId(startGrudge); onGrudgeStarted?.(); } }, [startGrudge]); // eslint-disable-line react-hooks/exhaustive-deps
  const leadBug = lead && fighters.find((bug) => bug.id === lead);
  const kind = step?.kind;
  const named = kind === 'call' || kind === 'post';
  const custom = stakeRaw !== null && !stakeChips(b).includes(Number(stakeRaw)) || (stakeRaw === '');
  const stake = named ? (stakeRaw === null ? openingStake(b) : cleanStake(stakeRaw, b)) : 0;
  const me = kind === 'accept' ? fighters.find((bug) => bug.id === challenge?.toBug) || null : mine;
  const them = kind === 'accept' ? (b.roster.find((r) => r.ownerId === challenge?.from && r.id === challenge?.fromBug) || { name: challenge?.fromBugName, species: null }) : row?.bug || null;
  const win = kind === 'accept' ? challenge?.win : row?.win ?? null;
  const terms = step && kind !== 'person' && kind !== 'squad-accept' ? termsFor(kind, { stake: named ? stake ?? 0 : kind === 'accept' ? challenge?.stake : row?.stake, risk: kind === 'accept' ? challenge?.risk : row?.risk, win }) : null;
  const why = terms ? (named && stake === null ? `Pick a stake in steps of ${money(b.stakeStep || 10)}.` : named && stake > stakeCap(b) ? `You can put up ${money(stakeCap(b))} at most.` : blocker({ mine: me || mine, b, unsaved, kind, row, call: challenge, stake })) : '';
  const sent = kind === 'call' && !stamp ? row?.sent : null; // the stamp holds the sheet as it was until it closes
  const owner = kind === 'accept' ? challenge?.fromName : row?.owner;
  const takeHome = async () => { if (b.openBout) await cancel(b.openBout.id); };

  const fight = async () => {
    settleScreen();
    if (why || busy) return;
    if (kind === 'bout' || kind === 'accept') {
      const ok = kind === 'bout' ? await join(row.id, mine.id, row.risk) : await accept(challenge.id, challenge.risk);
      if (ok) { setStep(null); onFight?.(me, them, owner); }
      return;
    }
    const ok = kind === 'call' ? await call(row.ownerId, row.bug.id, stake, mine.id) : await post(mine.id, stake);
    if (ok) { setStamp(kind === 'call' ? 'Called out' : 'Posted'); navigator.vibrate?.(15); setTimeout(() => { setStamp(''); setStep(null); settleScreen(); }, reduced ? 500 : 950); }
  };
  const sendSquad = async (to, bugs, amount, taunt) => { settleScreen(); if (await callPlayer(to, bugs, amount, taunt)) { setStamp('Called out'); navigator.vibrate?.(15); setTimeout(() => { setStamp(''); setStep(null); setLead(null); settleScreen(); }, reduced ? 500 : 950); } };
  const takeSquad = async (c, bugs) => {
    settleScreen();
    const first = fighters.find((bug) => bug.id === bugs[0]), theirs = c.bugs.find((bug) => !bug.fainted) || c.bugs[0];
    if (await acceptPlayer(c.id, bugs)) { setStep(null); onFight?.(first, theirs, c.fromName); }
  };
  const dropSquad = async (id) => { if (await dropPlayer(id)) close(); };
  const decline = async () => { if (await drop(challenge.id)) close(); };
  const withdraw = async () => { if (await drop(sent.id)) close(); };

  const note = !mine ? 'You need a hatched bug to fight. Watching is free.'
    : lost ? HEESHEE_NO_BATTLE
    : !mine.arena ? `Bouts unlock at level ${mine.arenaLevel}.`
    : mine.fainted ? <>{mine.name} fainted. <button className="linklike" onClick={() => navigate('/barn/center')}>Bug Center</button></>
    : unsaved ? 'Save or discard your Combat changes first.' : '';

  /** Tapping a friend: whatever they sent you, their open bout, or their sheet (a Grudge Match unless you called a bug of theirs out). */
  const tap = (p, e) => {
    if (p.kind === 'squad-accept') return open({ kind: 'squad-accept', id: p.ref }, e.currentTarget);
    if (p.kind === 'accept') return open({ kind: 'accept', id: p.ref }, e.currentTarget);
    if (p.kind === 'bout') return open({ kind: 'bout', key: p.key }, e.currentTarget);
    const calledBug = (b.challenges?.outgoing || []).some((c) => c.to === p.id) && !(b.playerChallenges?.outgoing || []).some((c) => c.to === p.id);
    return open({ kind: 'person', to: p.id, mode: calledBug ? 'one' : 'grudge' }, e.currentTarget);
  };
  const sub = (p) => p.tag === 'called' || p.tag === 'waiting' ? `${left(p.until - now)} left` : p.tag === 'now' ? `${p.stake ? `${money(p.stake)} up` : 'free'} · ${left(p.until - now)}` : '';
  const personLine = (p) => p.line || `${lineOf(p.id)}${p.allOut ? " Everyone's at the Bug Center." : ''}`;
  const fightsShown = allFights ? b.fights : b.fights.slice(0, 3);

  // ---- a friend's sheet: the Grudge Match | One bug switch over what each needs
  const person = kind === 'person' ? list.find((p) => p.id === step.to) || { id: step.to, name: nameOf(step.to), stats: null } : null;
  const switcher = person && <div className="rs-top">
    <button className="btn ghost rs-back" onClick={close} data-test="ring-back" aria-label="Back to the ring">‹ Ring</button>
    <div className="rs-seg" role="tablist" aria-label="Fight format">
      {[['grudge', 'Grudge Match'], ['one', 'One bug']].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={step.mode === id} className={step.mode === id ? 'on' : ''} onClick={() => setStep({ ...step, mode: id })} data-test={`mode-${id}`}>{label}</button>)}
    </div>
  </div>;
  const theirBugs = person ? b.roster.filter((bug) => bug.ownerId === person.id && bug.fights) : [];
  const theirBout = person ? (b.bouts || []).find((x) => x.hostId === person.id) : null;
  const theirRows = person ? rows.filter((r) => r.kind === 'call' && r.ownerId === person.id) : [];

  return <div className="barn-ring rs" data-test="barn-ring">
    <div className="rs-scroll">
      <p className="rs-kicker">Pick a fight</p>
      {leadBug ? <p className="small rs-hint" role="status" data-test="ring-lead">Pick who {leadBug.name} fights.</p>
        : note && <p className="small barn-ring-note" role="status" data-test={lost ? 'barn-heeshee-no-battle' : 'ring-note'}>{note}</p>}
      {list.length ? <ul className="rs-people" data-test="ring-people">{list.map((p) => <li key={p.key}>
        <button className={`rs-person${p.tag ? ` ${p.tag}` : ''}`} onClick={(e) => tap(p, e)}
          data-test={{ 'squad-accept': 'squad-incoming', accept: 'challenge-incoming', bout: 'bout-listing', person: 'person' }[p.kind]} data-who={p.name}
          aria-label={`${p.name}${p.tag ? `, ${TAG[p.tag].toLowerCase()}` : ''}${rival(p.id).here ? ', in the barn now' : ''}. ${personLine(p).replace(/\.$/, '')}${sub(p) ? `. ${sub(p)}` : ''}`}>
          <Bust id={p.id} name={p.name} avatar={rival(p.id).avatar} />
          <span className="rs-person-who"><span className="rs-person-name"><b>{p.name}</b><Stats stats={p.stats} /></span><small>{rival(p.id).here && <span className="rs-here" data-test="person-here">In the barn now · </span>}{personLine(p)}</small></span>
          {p.tag ? <span className="rs-person-tag">{TAG[p.tag]}{sub(p) && <small className="num">{sub(p)}</small>}</span> : <span className="rs-chev" aria-hidden="true">›</span>}
        </button>
      </li>)}</ul> : <p className="small muted rs-empty" data-test="roster-empty">Nobody else has a bug old enough. Quiet barn.</p>}
      {b.openBout ? <div className="rs-person anyone up" data-test="bout-waiting">
        <Thumb bug={b.openBout.fighter} />
        <span className="rs-person-who"><b>{b.openBout.fighter.name} is standing in the ring</b><small className="num">{b.openBout.stake ? `${money(b.openBout.stake)} held` : 'free'} · {left(b.openBout.expiresAt - now)} left</small></span>
        <button className="btn ghost small" onClick={() => cancel(b.openBout.id)} disabled={busy} data-test="bout-cancel">Take {b.openBout.fighter.name} home{b.openBout.stake > 0 ? ` · ${money(b.openBout.stake)} back` : ''}</button>
      </div> : mine && <button className="rs-person anyone" onClick={(e) => open({ kind: 'post' }, e.currentTarget)} data-test="bout-post-open">
        <span className="rs-bust anyone" aria-hidden="true">?</span>
        <span className="rs-person-who"><b>Anyone</b><small>Leave one bug in the ring for an hour.</small></span>
        <span className="rs-chev" aria-hidden="true">›</span>
      </button>}

      <p className="rs-kicker sub">Lately</p>
      {(b.rots || []).length > 0 && <ul className="rs-lately rs-rots" data-test="ring-rots">{b.rots.map((r) => <li key={`${r.by}-${r.on}-${r.at}`}><span className="rs-rot"><Chicken />{r.by} let {r.on}'s Grudge Match rot. <span className="muted">· {ago(r.at)}</span></span></li>)}</ul>}
      {b.fights.length ? <ul className="rs-lately" data-test="ring-lately">{fightsShown.map((f) => { const [first, second] = f.sides; return <li key={f.id} data-test="fight-row">
        <span><b>{f.winner === null ? `${first.name} and ${second.name} drew` : `${f.sides[f.winner].name} beat ${f.sides[1 - f.winner].name}`}</b>
          <small>{f.format === 'challenge' && <span className="rs-flag" data-test="fight-grudge">Grudge Match</span>}{first.owner} v {second.owner} · {f.pot ? money(f.pot) : 'free'} · {ago(f.at)}</small></span>
        <button className="btn ghost small" onClick={() => watch(f.id)} disabled={busy} data-test="fight-watch">Watch</button>
      </li>; })}</ul> : <p className="small muted rs-empty" data-test="fights-empty">No fights yet. The bottle caps are gathering dust.</p>}
      {b.fights.length > 3 && <button type="button" className="linklike rs-more" onClick={() => setAllFights(!allFights)} aria-expanded={allFights} data-test="fights-all">{allFights ? 'Fewer' : `All results (${b.fights.length})`}</button>}
    </div>

    {step && !gone && <div className="rs-sheet-wrap" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {kind === 'person' && step.mode === 'grudge' ? <div ref={sheet} className={`rs-sheet pc-sheet${stamp ? ' stamped' : ''}`} role="dialog" aria-modal="true" aria-label={`Grudge Match with ${person.name}`} data-test="squad-sheet" data-kind="squad">
        <PlayerChallenge key={person.id} b={b} meId={meId} now={now} busy={busy} unsaved={unsaved} fighters={fighters} stamp={stamp} Thumb={Thumb} onClose={close} send={sendSquad} drop={dropSquad}
          to={person.id} lead={lead} here={!!rival(person.id).here} top={switcher} head={<PersonHead id={person.id} name={person.name} avatar={rival(person.id).avatar} stats={person.stats} line={headOf(person.id, person.name)} />} theirs={theirBugs} onTakeHome={takeHome} />
        {stamp && <div className="rs-stamp" role="status" data-test="matchup-stamp"><span>{stamp}</span></div>}
      </div>
      : kind === 'person' ? <div ref={sheet} className="rs-sheet rs-one" role="dialog" aria-modal="true" aria-label={`One bug against ${person.name}`} data-test="one-sheet">
        {switcher}
        <div className="pc-body">
          <PersonHead id={person.id} name={person.name} avatar={rival(person.id).avatar} stats={person.stats} line={headOf(person.id, person.name)} />
          {theirBout && <div className="rs-bout-up" data-test="their-bout"><span><b>{theirBout.fighter.name} is standing in the ring.</b> <span className="num muted">{theirBout.stake ? `${money(theirBout.stake)} up` : 'free'} · {left(theirBout.expiresAt - now)} left</span></span>
            <button className="btn small" onClick={() => open({ kind: 'bout', key: `bout:${theirBout.id}`, back: step })} data-test="step-in">Step in</button></div>}
          {fighters.length > 1 && <div className="pc-block"><span className="pc-label">With</span>
            <div className="rs-swap" role="radiogroup" aria-label="Fight with">{fighters.map((bug) => <button key={bug.id} role="radio" aria-checked={bug.id === mine?.id} className={`rs-swap-pick${bug.id === mine?.id ? ' on' : ''}`} onClick={() => setWithId(bug.id)} disabled={bug.fainted} data-test="ring-with" aria-label={`Fight with ${bug.name}, ${bug.hp} of ${bug.maxHp} HP`}><Thumb bug={bug} /><small>{bug.name}</small><small className="num muted">{bug.fainted ? `0/${bug.maxHp}` : `${bug.hp}/${bug.maxHp}`}</small></button>)}</div>
          </div>}
          <div className="pc-block"><span className="pc-label">{theirBout ? `Or call out one of ${person.name}'s` : `Call out one of ${person.name}'s`}</span>
            {theirRows.length ? <ul className="rs-list" data-test="ring-list">{theirRows.map((r) => <li key={r.key}>
              <button className="rs-row" onClick={() => open({ kind: 'call', key: r.key, back: step })} disabled={!r.can && !r.sent} data-test="roster-bug" aria-label={`${r.bug.name}, level ${r.bug.level} ${BY_ID[r.bug.species]?.name || 'bug'}${r.bug.maxHp ? `, ${r.bug.hp} of ${r.bug.maxHp} HP` : ''}${r.win != null ? `, your chance ${pct(r.win)}%` : ''}`}>
                <Thumb bug={r.bug} />
                <span className="rs-who"><b>{r.bug.name}</b><small><span className="num">Lv {r.bug.level}{r.bug.maxHp ? ` · ${r.bug.hp}/${r.bug.maxHp} HP` : ''}</span></small>
                  <small className="rs-tag">{r.sent ? `Called out · ${left(r.sent.expiresAt - now)}` : !r.can ? r.why : r.busy ? 'In the ring' : 'Call out'}</small></span>
                {r.win != null ? <span className="rs-win" data-test="roster-line"><b className="num">{pct(r.win)}%</b><i aria-hidden="true"><s style={{ width: `${pct(r.win)}%` }} /></i></span> : <span className="rs-win" />}
              </button>
            </li>)}</ul> : <p className="small muted">None of {person.name}'s bugs can fight right now.</p>}
          </div>
        </div>
      </div>
      : kind === 'squad-accept' ? <div ref={sheet} className={`rs-sheet pc-sheet${stamp ? ' stamped' : ''}`} role="dialog" aria-modal="true" aria-label={TITLE[kind]} data-test="squad-sheet" data-kind={kind}>
        <PlayerChallenge b={b} meId={meId} now={now} busy={busy} unsaved={unsaved} fighters={fighters} challenge={squadCall} stamp={stamp} Thumb={Thumb} onClose={close} send={sendSquad} accept={takeSquad} drop={dropSquad} here={!!rival(squadCall.from).here}
          head={<PersonHead id={squadCall.from} name={`${squadCall.fromName} called you out`} avatar={rival(squadCall.from).avatar} stats={list.find((p) => p.id === squadCall.from)?.stats} line={headOf(squadCall.from, squadCall.fromName)} />} onTakeHome={takeHome} />
        {stamp && <div className="rs-stamp" role="status" data-test="matchup-stamp"><span>{stamp}</span></div>}
      </div> : <div ref={sheet} className={`rs-sheet${stamp ? ' stamped' : ''}`} role="dialog" aria-modal="true" aria-label={TITLE[kind]} data-test="matchup" data-kind={kind}>
        <div className="rs-top">
          <button className="btn ghost rs-back" onClick={close} data-test="ring-back" aria-label={step.back ? 'Back' : 'Back to the ring'}>{step.back ? '‹ Back' : '‹ Ring'}</button>
          <span className="rs-kicker">{TITLE[kind]}</span>
          {kind === 'bout' && row && <span className="small num muted">{left(row.expiresAt - now)} left</span>}
          {kind === 'accept' && challenge && <span className="small num muted">{left(challenge.expiresAt - now)} left</span>}
        </div>
        <div className="rs-tape">
          <Corner bug={me || mine} owner="You" side="you" reduced={reduced} Thumb={Thumb} />
          <span className="rs-vs" aria-hidden="true">vs</span>
          <Corner bug={kind === 'post' ? null : them} owner={kind === 'post' ? 'Whoever answers' : owner} side="them" reduced={reduced} Thumb={Thumb} />
        </div>
        <Line win={kind === 'post' ? null : win} note={kind === 'post' ? 'Anyone can join. The line sets what they put up.' : them?.species ? edgeNote((me || mine)?.species, them.species) : ''} />
        {kind !== 'accept' && fighters.length > 1 && !sent && !other && <div className="rs-swap" role="radiogroup" aria-label="Fight with">
          {fighters.map((bug) => <button key={bug.id} role="radio" aria-checked={bug.id === mine?.id} className={`rs-swap-pick${bug.id === mine?.id ? ' on' : ''}`} onClick={() => setWithId(bug.id)} disabled={bug.fainted} data-test="matchup-swap" aria-label={`Fight with ${bug.name}, ${bug.hp} of ${bug.maxHp} HP`}><Thumb bug={bug} /><small>{bug.name}</small><small className="num muted">{bug.fainted ? `0/${bug.maxHp}` : `${bug.hp}/${bug.maxHp}`}</small></button>)}
        </div>}
        {named && !sent && <div className={`rs-stake${other ? ' padding' : ''}`} role="group" aria-label="Your stake">
          {other ? <StakePad value={stakeRaw ?? ''} step={b.stakeStep || 10} onChange={setStakeRaw} onDone={() => setOther(false)} />
            : <>{stakeChips(b).map((v) => <button key={v} className={`rs-chip${!custom && stake === v ? ' on' : ''}`} aria-pressed={!custom && stake === v} onClick={() => setStakeRaw(String(v))} data-test="stake-chip">{v ? money(v) : 'Free'}</button>)}
              <button className={`rs-chip${custom ? ' on' : ''}`} aria-pressed={custom} onClick={() => { setOther(true); setStakeRaw(''); }} data-test="stake-other">{custom && stake !== null ? money(stake) : 'Other'}</button></>}
        </div>}
        <p className="rs-terms num" data-test="matchup-terms">{sent ? `Called out${sent.stake ? ` for ${money(sent.stake)}` : ''}. ${owner} has ${left(sent.expiresAt - now)} to answer.`
          : kind === 'post' ? (terms.you ? `You put up ${money(terms.you)}. Winner takes the pot.` : 'Nothing on it but pride.')
          : !terms.you && !terms.them ? 'No money on it. Just the grudge.'
          : `You put up ${money(terms.you)} · ${owner} puts up ${money(terms.them)} · winner takes ${money(terms.you + terms.them)}`}</p>
        {why && !sent && !stamp && <p className="rs-why small" role="status" data-test="matchup-why">{why}{b.openBout && /open bout/.test(why) ? <> <button type="button" className="linklike" onClick={takeHome} disabled={busy} data-test="take-home">Take {b.openBout.fighter.name} home{b.openBout.stake ? ` · ${money(b.openBout.stake)} back` : ''}</button></> : null}</p>}
        <div className="rs-go">
          {sent ? <button className="btn rs-big ghost" onClick={withdraw} disabled={busy} data-test="challenge-withdraw" data-autofocus>Withdraw the challenge</button>
            : <button className={`btn rs-big${kind === 'bout' || kind === 'accept' ? ' fight' : ''}`} onClick={fight} disabled={busy || !!why || !!stamp} data-autofocus
              data-test={{ bout: 'bout-join', accept: 'challenge-accept', call: 'challenge-send', post: 'bout-post' }[kind]}>
              {busy ? 'One moment…' : kind === 'bout' || kind === 'accept' ? <><span className="rs-fight-word">Fight!</span>{terms.you ? <small className="num">risk {money(terms.you)}</small> : null}</>
                : kind === 'call' ? <>Call out {row?.bug.name}{stake ? <small className="num">{money(stake)}</small> : <small>free</small>}</>
                : <>Post the bout{stake ? <small className="num">{money(stake)}</small> : <small>free</small>}</>}
            </button>}
          {kind === 'accept' && <button className="btn ghost rs-small" onClick={decline} disabled={busy || !!stamp} data-test="challenge-decline">Decline</button>}
        </div>
        {kind === 'bout' && row && !step.back && <button type="button" className="linklike rs-or" onClick={() => open({ kind: 'person', to: row.ownerId, mode: 'grudge' })} data-test="bout-to-grudge">Or call {row.owner} out for a Grudge Match</button>}
        {stamp && <div className="rs-stamp" role="status" data-test="matchup-stamp"><span>{stamp}</span></div>}
      </div>}
    </div>}
  </div>;
}
