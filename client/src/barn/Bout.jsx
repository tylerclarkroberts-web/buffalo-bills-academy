// The ring. Every bug fight plays here: a Barn bout, a mine battle, or a replay of either. The server decides each
// blow; this stages them (boutFx.js has the timeline and the drawing) with HP bars, callouts and sounds. While a
// fight is live, the panel under the ring lines up your bug's next moves; nothing else here can change a result.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { money } from '../util.js';
import { api } from '../api.js';
import { BY_ID } from '../../../server/engine/creatures.js';
import { planBout, boutPlayhead, locate, roundStart, drawBout, styleOf, STYLES, EFFECT_COLOR, introLine, verdictLine } from './boutFx.js';
import { voice, sfx, music, announce, setSound, readStoredSound, writeStoredSound } from './sfx.js';
import { spriteCanvas } from './sprite.js';
import { navigate } from '../App.jsx';
import { TypeChip } from './BugCard.jsx';
import FactCard from './FactCard.jsx';
import { shouldShowCatchFacts } from '../../../server/engine/bug-facts.js';
import { TYPES, MOVE_TYPES, typeOf, edge } from '../../../server/engine/bug-types.js';
import { JAR_TIERS } from '../../../server/engine/jars.js';
import SteezeShow from './SteezeShow.jsx';
import { keptLine } from './evoBadge.js';
import './barn.css';

const EXTRA = { pierce: 'pierce', guard: 'guard', venom: 'venom', weaken: 'weaken', drain: 'drain', spines: 'spines', jam: 'jam', parry: 'guard', interrupt: 'pierce' };
function landSound({ kind, r }) {
  if (r.surged) sfx.surge?.();
  if (r.traits?.length) sfx.trait?.();
  if (kind === 'hatch') return sfx.hatch();
  if (kind === 'tick') return sfx.venom();
  if (kind === 'parry') return sfx.parry();
  if (kind === 'brace') return sfx.brace();
  if (kind === 'heal') return sfx.heal();
  if (r.bounced) return sfx.bounce();
  if (!r.hit) return sfx.whiff();
  if (r.shattered) sfx.shatter();
  if (r.interrupted || r.startled) sfx.interrupt();
  if (r.critical) return sfx.crit();
  if (r.eff > 0) sfx.superHit?.();
  else if (r.clank) sfx.clank?.();
  sfx.whack(r.tier); if (EXTRA[r.effect]) sfx[EXTRA[r.effect]]();
  if (r.laid) sfx.lay();
  if (r.back) { if (r.parried) sfx.counter(); else if (r.effect === 'takedown') sfx.whack(0); else sfx.prick(); }
}
const turns = (n) => `${n} ${n === 1 ? 'turn' : 'turns'}`;
// What a bug has on it, in the order shown. An egg and a jam say how many of that bug's own turns they have left.
const STATUS = [['guard', 'Guarded'], ['brace', 'Braced'], ['parry', 'Clammed up'], ['spines', 'Spines up'], ['poison', 'Poisoned'], ['egg', (n) => `Egg: ${turns(n)}`], ['jam', (n) => `Jammed: ${turns(n)}`], ['weak', 'Weakened']];
const DOES = { strike: 'Strike', guard: 'Hit + guard', venom: 'Hit + poison', pierce: 'Pierce', heal: 'Heal', weaken: 'Hit + weaken', bounce: 'Brace', flourish: 'Show',
  tackle: '100% even', quick: 'Priority +1', cleave: '20% crit', headbutt: 'Flinch?', swift: 'Never misses', takedown: '25% recoil' };
const TAG = { guard: 'guard', pierce: 'pierce', weaken: 'weaken', drain: 'drain', spines: 'spines', egg: 'egg', jam: 'jam', jump: 'flinch', startle: 'flinch?', heckle: 'heckle', burst: 'faints',
  cleave: '20% crit', headbutt: 'flinch?', swift: 'never misses', takedown: 'recoil' };
const BLOCKED = { 'used up': 'used up', 'first turn only': 'first turn only', heckled: 'heckled: attacks only' };
export const QUEUE_MAX = 1;
const FAST = 3; // a replay's fast-forward: every blow and pause at three times the speed
const pct = (n) => `${Math.round(n * 100)}%`;
const span = ([lo, hi]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
/** A move's odds as the server last worked them out, short for its button and in full under the buttons. */
const brief = (m) => {
  const what = m.effect === 'clam' ? `Block ${pct(m.parry)} · ${pct(m.back)} back`
    : m.effect === 'dead' ? `${pct(m.chance)} it works`
    : m.heal !== undefined ? `Heal ${m.heal}`
    : m.dmg ? `${pct(m.hit)} · ${span(m.dmg)}${m.effect === 'venom' ? (m.venom ? ' + poison' : '') : m.effect === 'dash' ? (m.dash ? ' + tag in' : ' + dodge') : TAG[m.effect] ? ` + ${TAG[m.effect]}` : ''}`
    : DOES[m.effect] || '';
  const odds = m.chance !== undefined && m.chance < 1 && m.effect !== 'dead' ? ` · ${pct(m.chance)}` : m.fade < 1 ? ` · extra ${pct(m.fade)}` : '';
  return `${what}${odds}${m.left != null ? ` · ${m.left} left` : ''}`;
};
/** Why a move cannot be picked this turn, as its button says it. */
const blockedText = (m) => (m.jammed ? `jammed · ${turns(m.readyIn)}` : BLOCKED[m.blocked] || (m.blocked ? m.blocked : ''));
const RIDERS = ['drain', 'spines', 'egg', 'jam'];
/** What a stranger move adds to its hit, as things stand: the rest of the sentence that begins "N% to hit, N damage". */
function rider(m, them) {
  if (m.effect === 'drain') return m.drain[1] ? `, and drinks back ${span(m.drain)} HP` : '';
  if (m.effect === 'spines') return `, then raises spines: the next bug to hit it takes ${pct(m.spines)} of that hit back`;
  if (m.effect === 'egg') return m.egg ? `, and lays an egg in ${them} that hatches for ${m.egg[0]} damage in ${turns(m.egg[1])}` : ` (${them} already has an egg in it)`;
  if (m.effect === 'jam') return m.jam[1] ? `, and ${them} cannot use ${m.jam[1]} for ${turns(m.jam[0])}` : '';
  return '';
}
/** A move in plain words, as things stand right now: odds, damage and what else it does. On its button and read aloud. */
function explain(m, them) {
  const left = m.left != null && !m.blocked ? ` ${m.left} left this fight.` : '';
  const again = m.chance < 1 ? ` Only ${pct(m.chance)} to work, because you used it last turn too.` : '';
  if (m.effect === 'clam') return `Goes first. Blocks ${pct(m.parry)} of this round's hit and sends ${pct(m.back)} of it back.${again}`;
  if (m.effect === 'dead') return `Goes first, once a fight. ${pct(m.chance)} chance this round's hit does half and cannot knock it out. Otherwise that hit does 25% more.${left}`;
  if (m.heal !== undefined) return `Heals ${m.heal} HP${m.surged ? ' and cures poison' : ''}.${left}`;
  if (m.bounce) return `Goes first. Sends ${m.bounce > 1 ? pct(m.bounce) : 'all'} of the next hit straight back, unless that hit pierces.${again}`;
  if (!m.dmg) return m.description;
  const poison = m.venom ? `, then poisons for ${m.venom[0]} a turn for ${turns(m.venom[1])}` : m.effect === 'venom' ? `, but ${them} is already poisoned` : '';
  const extra = RIDERS.includes(m.effect) ? `${poison}${rider(m, them)}`
    : m.effect === 'venom' ? poison
    : m.weaken ? `, and ${them}'s next hit does ${pct(m.weaken)} less`
    : m.guard ? `, and blocks ${pct(m.guard)} of the next hit`
    : m.effect === 'pierce' ? ', ignoring armour and braces'
    : m.effect === 'jump' ? `, and ${them} loses its turn. First turn only; any later it does nothing`
    : m.effect === 'lurk' ? `, but only if ${them} attacks this round. Otherwise nothing`
    : m.effect === 'startle' ? `, with a ${pct(m.startle)} chance ${them} loses its turn`
    : m.effect === 'heckle' ? (m.heckle ? `, then ${them} can only attack for ${turns(m.heckle)}` : `; ${them} is already heckled`)
    : m.effect === 'dash' ? (m.dash ? ', then your next bug tags in' : `; if it goes first, ${them}'s attack has a 50% chance to miss`)
    : m.effect === 'burst' ? '. Faints unless it knocks the foe out'
    : m.effect === 'headbutt' ? `, and if faster, a ${pct(m.startle)} chance ${them} loses its turn`
    : m.effect === 'swift' ? ', and never misses'
    : m.effect === 'takedown' ? (m.recoil ? `, costing ${span(m.recoil)} recoil` : ', costing 25% recoil') : '';
  const fade = m.fade < 1 && m.effect !== 'startle' && m.effect !== 'headbutt' ? ` The extra only works ${pct(m.fade)} of the time, because you used it last turn too.` : '';
  return `${m.priority > 0 ? 'Goes first. ' : ''}${pct(m.hit)} to hit, ${span(m.dmg)} damage${extra}.${m.crit > 0.1 ? ` ${pct(m.crit)} chance of a critical hit.` : ''}${m.surgeHeal ? ` Heals ${m.surgeHeal} HP.` : ''}${m.moveType === 'normal' ? ' Always 100% vs any type.' : ''}${fade}${left}`;
}

const FIRST = { speed: (who) => `${who} is faster, so it goes first.`, priority: (who, move) => `${move} is a quick move, so ${who} goes first.`, coin: (who) => `Same speed: ${who} wins the toss and goes first.` };
/** Under the ring: this round blow by blow, each line saying who did what to whom. Earlier rounds fold away. */
function RoundLog({ plan, pos, opening }) {
  const at = Math.min(pos.i, plan.beats.length - 1), box = useRef(null);
  useLayoutEffect(() => { const el = box.current?.closest('.bout-line'); if (el) el.scrollTop = el.scrollHeight; }, [at, pos.phase]);
  if (at < 0) return <span ref={box}>{opening}</span>;
  const start = roundStart(plan.beats, at), playing = pos.phase !== 'wait' && pos.i < plan.beats.length;
  // a blow's sentence shows once it lands (it gives the result away); who goes first shows as the round starts
  const lines = (from, to, said) => plan.beats.slice(from, to).flatMap((b) => [
    ...(b.r.first && FIRST[b.r.first] ? [<li key={`f${b.i}`} className="bout-log-order">{FIRST[b.r.first](b.fighters[b.r.by]?.name, b.r.ability)}</li>] : []),
    ...(b.i < said ? [<li key={b.i} className={playing && b.i === at ? 'now' : ''}>{b.r.line}</li>] : []),
  ]);
  return <div className="bout-log" data-test="bout-log" ref={box}>
    {plan.beats[at].r.round != null && <b className="bout-log-round">Round {plan.beats[at].r.round}</b>}
    <ol>{lines(start, at + 1, playing && pos.phase !== 'land' ? at : at + 1)}</ol>
    {start > 0 && <details className="bout-log-earlier"><summary>Earlier rounds</summary><ol>{lines(0, start, start)}</ol></details>}
  </div>;
}

const pauseMs = (ms) => new Promise((done) => setTimeout(done, ms));
/**
 * A wild bug your bug has knocked out: pick any carried jar tier and chuck it before the bug wakes.
 * Plays 1–2–3 suspense wobbles zoomed onto the tunnel floor: *CLICK!* sparkles or a lid blowout + free swing.
 */
function Jar({ jar, jarOptions = null, yours, level, onJar, setToss, reduced }) {
  const [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const ownedOpts = (jarOptions || []).filter((o) => o.have > 0);
  const [pickedId, setPickedId] = useState(() => ownedOpts.find((o) => o.id === 'jar')?.id || ownedOpts[0]?.id || 'jar');
  const activeId = ownedOpts.some((o) => o.id === pickedId) ? pickedId : (ownedOpts[0]?.id || 'jar');
  const sel = (jarOptions || []).find((o) => o.id === activeId) || { id: activeId, short: JAR_TIERS[activeId]?.short || 'Jar', name: JAR_TIERS[activeId]?.name || 'Specimen Jar', chance: jar.chance, have: jar.have, boosted: false, master: false };
  useEffect(() => { if (!said) return undefined; const id = setTimeout(() => setSaid(''), 3400); return () => clearTimeout(id); }, [said]);
  const why = jar.replaceBlocked || (!jar.have ? 'No jars or bags to catch it with' : !jar.room ? 'No free stall to keep it in' : '');
  const throwIt = async () => {
    setBusy(true);
    let finishReveal;
    const landed = new Promise((done) => { finishReveal = done; });
    setToss({ phase: reduced ? 'wobble' : 'fly', jar: activeId, step: 0, total: 3 });
    if (!reduced) sfx.whiff?.();
    const res = await onJar(landed, jarOptions ? activeId : undefined);
    const held = typeof res === 'object' && res !== null ? res.held : res;
    if (held !== true && held !== false) {
      finishReveal?.();
      setToss(null);
      setSaid(String(held));
      setBusy(false);
      return;
    }
    const shakes = typeof res === 'object' && res !== null && res.shakes ? res.shakes : (held ? 3 : 2);
    const usedJar = typeof res === 'object' && res !== null && res.jar ? res.jar : activeId;
    const freeSwing = typeof res === 'object' && res !== null ? res.freeSwing : null;
    if (reduced) {
      await pauseMs(260);
    } else {
      await pauseMs(420);
      sfx.jarThunk?.();
      for (let s = 1; s <= shakes; s++) {
        setToss({ phase: 'wobble', jar: usedJar, step: s, total: 3 });
        sfx.jarWobble?.(s);
        await pauseMs(380);
        setToss({ phase: 'pause', jar: usedJar, step: s, total: 3 });
        await pauseMs(420);
      }
    }
    if (held) {
      setToss({ phase: 'held', jar: usedJar, step: shakes, total: 3 });
      sfx.jarClick?.();
      sfx.fanfare?.();
      await pauseMs(reduced ? 320 : 950);
      finishReveal?.();
      setToss(null);
    } else {
      setToss({ phase: 'miss', jar: usedJar, step: shakes, total: 3, freeSwing });
      sfx.lidPop?.();
      setTimeout(() => sfx.whack?.(2), reduced ? 40 : 180);
      if (freeSwing?.line) setSaid(freeSwing.line);
      await pauseMs(reduced ? 420 : 1350);
      finishReveal?.();
      setToss(null);
    }
    setBusy(false);
  };
  return (
    <div className="bout-jar-wrap" data-test="bout-jar-wrap">
      {yours !== undefined && <span className={`bout-jar-kept num${yours ? '' : ' new'}`} data-test="jar-kept">{keptLine(yours)}</span>}
      {jarOptions && ownedOpts.length > 0 && (
        <div className="bout-jar-tiers" role="radiogroup" aria-label="Container tier" data-test="bout-jar-tiers">
          {ownedOpts.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={o.id === activeId}
              disabled={busy}
              className={`bout-jar-opt${o.id === activeId ? ' on' : ''}${o.boosted ? ' boost' : ''}${o.master ? ' master' : ''}`}
              onClick={() => setPickedId(o.id)}
              data-test={`jar-opt-${o.id}`}
            >
              <span>{o.emoji} {o.short} ×{o.have}</span>
              <small className="num">{o.master ? '100%' : pct(o.chance)}{o.boosted && !o.master ? ' ⚡' : ''}</small>
            </button>
          ))}
        </div>
      )}
      <button className={`btn small bout-jar${why ? '' : ' ready'}${sel.master ? ' master' : ''}`} onClick={throwIt} disabled={busy || !!why} data-test="bout-jar">
        {said || why || `${jar.replaces ? `Jar & replace ${jar.replaces.name}` : `Throw ${jarOptions ? sel.short : 'a jar'}`} · ${sel.master ? '100% CATCH' : `${pct(sel.chance)} to hold`}${jar.keeps < level ? ` · arrives Lv ${jar.keeps}` : ''}`}
        <small> · {jar.replaces ? `lets ${jar.replaces.name} (Lv ${jar.replaces.level}) go · ` : ''}{jar.left} {jar.left === 1 ? 'throw' : 'throws'} left{jar.have > 0 ? `, ${jar.have} ${jar.have === 1 ? 'left' : 'total'}` : ''}{jar.farm ? (jar.duplicate ? ' · in barn: to GFR Farms' : ' · stalls full: to GFR Farms') : jar.bumped ? ` · stalls full: ${jar.bumped} to GFR Farms` : ''}</small>
      </button>
    </div>
  );
}
/** The thrown container over the ring: zooms on the tunnel floor through 1–2–3 wobbles, *CLICK!* sparkles, or lid blowout. */
function Toss({ toss }) {
  const phase = typeof toss === 'string' ? toss : toss?.phase;
  const jar = (typeof toss === 'object' && toss?.jar) || 'jar';
  const step = (typeof toss === 'object' && toss?.step) || 0;
  const total = (typeof toss === 'object' && toss?.total) || 3;
  const freeSwing = typeof toss === 'object' ? toss?.freeSwing : null;
  const isVelvet = jar === 'jar-velvet', isVac = jar === 'jar-shopvac', isMayo = jar === 'jar-mayo';
  return <div className={`bout-toss ${phase} ${jar}`} data-test="bout-toss" data-toss={phase} data-step={step}>
    <svg viewBox="0 0 40 54" aria-hidden="true">
      {isVelvet ? (
        <>
          <g className="lid">
            <rect x="11" y="5" width="18" height="4" rx="1.5" fill="#ffd43b" stroke="#5a421c" />
            <path d="M10 4 L15 9 M30 4 L25 9" stroke="#ffd43b" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <path d="M12 9h16l5 9-2 26q0 6-6 6H15q-6 0-6-6l-2-26z" fill="#63269c" stroke="#ffd43b" strokeWidth="1.6" />
          <path d="M15 22 L20 17 L25 22 L20 27 Z" fill="#ffd43b" />
        </>
      ) : isVac ? (
        <>
          <g className="lid">
            <rect x="12" y="2" width="16" height="5" rx="2" fill="#e03131" stroke="#3a0a0a" />
            <rect x="8" y="6" width="24" height="5" rx="2" fill="#c92a2a" stroke="#3a0a0a" />
          </g>
          <rect x="8" y="11" width="24" height="34" rx="3" fill="#adb5bd" stroke="#2d3436" strokeWidth="1.6" />
          <rect x="8" y="33" width="24" height="12" rx="2" fill="#495057" />
          <path d="M12 15v16" stroke="#f8f9fa" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <rect className="lid" x={isMayo ? '10' : '7'} y="2" width={isMayo ? '20' : '26'} height="7" rx="2" fill={isMayo ? '#2f6fb0' : '#339af0'} stroke="#183153" />
          <path d="M11 9h18v4q6 3 6 10v22q0 6-6 6H11q-6 0-6-6V23q0-7 6-10z" fill={isMayo ? 'rgba(244,238,210,.58)' : 'rgba(180,235,255,.45)'} stroke="#e8fdff" strokeWidth="1.6" />
          {isMayo && <rect x="11" y="22" width="18" height="12" rx="1.5" fill="#fff3bf" stroke="#c92a2a" strokeWidth="1.2" />}
          <path d="M11 20v22" stroke="rgba(255,255,255,.78)" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
    {(phase === 'wobble' || phase === 'pause') && step > 0 && (
      <span className="bout-shake-pips" aria-label={`Shake ${step} of ${total}`}>
        {Array.from({ length: total }, (_, idx) => <i key={idx} className={idx < step ? 'on' : ''} />)}
      </span>
    )}
    {phase === 'held' && <strong className="bout-stamp end">*CLICK!* CAUGHT!</strong>}
    {phase === 'miss' && <strong className="bout-stamp crit">{freeSwing ? 'FREE SWING!' : 'IT BROKE OUT!'}</strong>}
  </div>;
}

function SquadIcon({ species, level, style }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, bug = BY_ID[species]; if (!c || !bug) return;
    c.width = 48; c.height = 48;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, 48, 48);
    x.drawImage(spriteCanvas(bug, style, level, 1), 0, 0, 48, 48);
  }, [species, level, JSON.stringify(style || null)]);
  return <canvas ref={ref} className="bout-squad-img" aria-hidden="true" />;
}

const clockText = (ms) => `${Math.floor(ms / 60e3)}:${String(Math.floor((ms % 60e3) / 1000)).padStart(2, '0')}`;
/** Counts down to `ms` from when it was last handed a new value, a tick a second. */
function useCountdown(ms, key) {
  const due = useMemo(() => Date.now() + (ms || 0), [key, ms]);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  return Math.max(0, due - Date.now());
}

/**
 * Under the ring while a fight is live. One phase at a time: choosing (the clock runs, nothing happens until you pick or
 * press "Let it pick"), locked (waiting on the other corner), playing out (no buttons), or left to the bug.
 */
function Moves({ bout, resolving, onLine, onForfeit, quit, setQuit, onSparAct, onInspectMove }) {
  const [mine, setMine] = useState(null); // what you just tapped, until the server answers
  const [surgeOn, setSurgeOn] = useState(false);
  const [deck, setDeck] = useState('fight'); // fight | stalls | bag
  const grit = bout.grit?.[0] || 0, gritMax = bout.gritMax || 3, gritFull = grit >= gritMax && !!bout.surge;
  const sent = JSON.stringify(bout.queue || []);
  useEffect(() => { setMine(null); }, [sent, bout.rounds?.length]);
  useEffect(() => { if (!gritFull) setSurgeOn(false); }, [gritFull]);
  const waitMode = !!(bout.spar && !bout.spar.autoClock && onSparAct);
  const sparTarget = bout.spar?.coach?.done ? null : bout.spar?.coach?.target;
  const allMoves = bout.moves || [];
  const baseId = (id) => (typeof id === 'string' && id.startsWith('surge:') ? id.slice(6) : id);
  const name = (id) => {
    if (typeof id === 'string' && id.startsWith('swap:')) {
      const slot = Number(id.slice(5)), mate = bout.party?.[slot];
      return `↪ ${mate?.name || 'Switch'}`;
    }
    const surged = typeof id === 'string' && id.startsWith('surge:');
    const found = allMoves.find((m) => m.id === baseId(id));
    return `${surged ? '⚡ ' : ''}${found?.name || id}`;
  };
  const queue = mine || bout.queue || [];
  const latest = useRef(queue); latest.current = queue;
  const line = (change, extra = {}) => { const next = change(latest.current); if (!next) return; latest.current = next; setMine(next); onLine?.(next, extra); };
  // The move spelled out under the buttons: the one you last touched, otherwise the one coming next.
  const [look, setLook] = useState(null);
  const preview = (m) => (m && surgeOn && bout.surge?.[m.id] ? { ...m, ...bout.surge[m.id], surged: true } : m);
  const shown = preview(allMoves.find((m) => m.id === look) || allMoves.find((m) => m.id === baseId(queue[0] || bout.next)) || allMoves[0]);
  const inspect = (id, s = surgeOn) => { setLook(id); onInspectMove?.(id, s); };
  const toggleSurge = () => {
    const nextOn = !surgeOn;
    setSurgeOn(nextOn);
    onInspectMove?.(shown?.id || baseId(queue[0] || bout.next), nextOn);
    if (queue[0]) {
      const id = baseId(queue[0]);
      if (bout.surge?.[id]) {
        const nextFirst = nextOn ? `surge:${id}` : id;
        line(() => [nextFirst]);
      }
    }
  };
  const pickMove = (m) => {
    if (!m) return;
    inspect(m.id);
    if (m.blocked) return;
    const canSurgeMove = !!(surgeOn && bout.surge?.[m.id]);
    const pickId = canSurgeMove ? `surge:${m.id}` : m.id;
    if (waitMode) {
      onSparAct(pickId);
      if (canSurgeMove) setSurgeOn(false);
      return;
    }
    line(() => [pickId], { act: true });
    if (canSurgeMove) setSurgeOn(false);
  };
  const keyRef = useRef(null);
  keyRef.current = { deck, allMoves, gritFull, pickMove, toggleSurge };
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const cur = keyRef.current;
      if (cur.deck !== 'fight') return;
      if (e.key >= '1' && e.key <= '6') {
        const m = cur.allMoves[Number(e.key) - 1];
        if (!m) return;
        e.preventDefault();
        cur.pickMove(m);
      } else if ((e.key === 'g' || e.key === 'G') && cur.gritFull) {
        e.preventDefault();
        cur.toggleSurge();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const party = bout.party || [], canSwapSquad = !!bout.canSwap && party.length > 1;
  const aliveSquad = party.filter((p) => !p.fainted).length;
  const you = bout.you.name, foe = bout.foeOwner || bout.them.owner || bout.them.name;
  const phase = waitMode ? 'spar' : bout.hold ? 'hold' : bout.auto ? 'auto' : resolving ? 'resolve' : bout.locked ? 'locked' : 'choose';
  const left = useCountdown(bout.hold ? bout.hold.msLeft : bout.msLeft, bout);
  const late = left < 30e3;
  const surgeBtn = gritFull && <button type="button" className={`btn small bout-surge-btn${surgeOn ? ' on' : ''}${sparTarget === 'surge' ? ' spar-target' : ''}`} aria-pressed={surgeOn} onClick={toggleSurge} data-test="bout-surge">⚡ Grit Surge</button>;
  return (
    <div className="bout-panel" data-test="bout-panel">
      {phase === 'spar' ? (gritFull && <div className="bout-queue">{surgeBtn}</div>) : (
        <div className={`bout-phase ${phase}`} aria-live="polite" data-test="bout-turn" data-phase={phase}>
          {phase === 'resolve' && <div className="bout-phase-row"><b className="bout-ask">Round {Math.max(1, (bout.round || 1) - 1)} is playing out…</b></div>}
          {phase === 'choose' && <>
            <div className="bout-phase-row">
              <b className="bout-ask">What will {you} do?</b>
              {bout.foeReady && <span className="small bout-ready-foe" data-test="bout-foe-ready">{foe} has picked</span>}
              {surgeBtn}
              <button type="button" className="bout-pick" onClick={() => line(() => [bout.next], { act: true })} data-test="bout-let-pick">Let {you} pick</button>
            </div>
            <div className="bout-phase-row">
              <span className={`bout-clock${late ? ' late' : ''}`} aria-hidden="true"><i style={{ width: `${Math.min(100, (left / (bout.pickMs || 300e3)) * 100)}%` }} /></span>
              <span className="small bout-clock-text num" role="timer" data-test="bout-clock">{clockText(left)} left, then {you} picks for itself</span>
            </div>
          </>}
          {phase === 'locked' && <div className="bout-phase-row">
            <b className="bout-ask">{name(queue[0] || bout.picked)} locked in</b>
            <span className="small num">Waiting for {foe}… {clockText(left)}</span>
            <button type="button" className="bout-pick" onClick={() => line(() => [])} data-test="bout-queued">Change</button>
          </div>}
          {phase === 'hold' && <div className="bout-phase-row">
            <b className="bout-ask">Waiting for {bout.hold.name || foe} to show up</b>
            <span className="small num">{clockText(left)}</span>
            {queue.length > 0 && <span className="small">{name(queue[0])} is locked in</span>}
          </div>}
          {phase === 'auto' && <div className="bout-phase-row">
            <b className="bout-ask">{you} is picking its own moves</b>
            <span className="small">Pick one to take over.</span>
          </div>}
        </div>
      )}
      <div className="bout-deck" inert={phase === 'resolve' || phase === 'locked'}>
      <div className="bout-deck-tabs" role="tablist" aria-label="Battle actions">
        <button type="button" role="tab" aria-selected={deck === 'fight'} className={`bout-deck-tab${deck === 'fight' ? ' on' : ''}`} onClick={() => { setQuit(false); setDeck('fight'); }} data-test="bout-tab-fight">⚔ Fight</button>
        <button type="button" role="tab" aria-selected={deck === 'stalls'} className={`bout-deck-tab${deck === 'stalls' ? ' on' : ''}`} onClick={() => { setQuit(false); setDeck('stalls'); }} data-test="bout-tab-stalls">🐞 Stalls{party.length > 1 ? ` ${aliveSquad}/${party.length}` : ''}</button>
        <button type="button" role="tab" aria-selected={deck === 'bag'} className={`bout-deck-tab${deck === 'bag' ? ' on' : ''}`} onClick={() => { setQuit(false); setDeck('bag'); }} data-test="bout-tab-bag">🍱 Bag{bout.bag?.lunch ? ' · 1' : ''}</button>
        {onForfeit && (
          !quit
            ? <button type="button" className="bout-deck-tab bail" onClick={() => setQuit(true)} data-test="bout-run">🏳 {bout.wild ? 'Run' : 'Towel'}</button>
            : <><button type="button" className="bout-deck-tab on" onClick={() => setQuit(false)}>Fight on</button><button type="button" className="bout-deck-tab bail confirm" onClick={() => { setQuit(false); onForfeit(); }} data-test="bout-forfeit">{bout.wild ? 'Give up' : 'Towel in'}</button></>
        )}
      </div>
      {deck === 'fight' && (
        <>
          <div className="bout-moves" role="group" aria-label={`${bout.you.name}'s moves`}>
            {allMoves.map((raw, idx) => {
              const m = preview(raw);
              const hitTarget = (sparTarget === m.id || sparTarget === 'any') && !m.blocked;
              return (
                <button key={m.id} className={`bout-move${m.jammed ? ' jammed' : ''}${m.surged ? ' surged' : ''}${hitTarget ? ' spar-target' : ''}`} style={{ '--fx': (m.jammed ? EFFECT_COLOR.jam : MOVE_TYPES[m.moveType]?.color) || EFFECT_COLOR[m.effect] }}
                  aria-disabled={!!m.blocked}
                  aria-label={`${m.name}. ${m.moveType ? `${MOVE_TYPES[m.moveType]?.name || m.moveType}. ` : ''}${m.priority > 0 ? `Priority +${m.priority}. ` : ''}${m.matchup ? `${m.matchup.label}. ` : ''}${m.blocked ? `${blockedText(m)}. ` : ''}${explain(m, bout.them.name)}`}
                  data-jammed={m.jammed ? '1' : undefined}
                  onClick={() => pickMove(m)}
                  onMouseEnter={() => inspect(m.id)} onFocus={() => inspect(m.id)} data-test={`bout-move-${m.id}`}>
                  <div className="bout-move-top">
                    <span className="bout-move-title">{idx < 6 && <kbd className="bout-key" aria-hidden="true">{idx + 1}</kbd>}<b>{m.name}</b></span>
                    <span className="bout-move-meta">
                      {m.priority > 0 && <em className="bout-prio">+{m.priority}</em>}
                      {m.moveType && <TypeChip type={m.moveType} small />}
                      {m.matchup && <em className={`bout-eff ${m.matchup.tone}`} title={m.matchup.label}>{m.matchup.edge > 0 ? '2×' : '½×'}</em>}
                    </span>
                  </div>
                  <small>{m.blocked ? blockedText(m) : waitMode ? brief(m) : explain(m, bout.them.name)}</small>
                </button>
              );
            })}
          </div>
          {waitMode && shown && <p className="small bout-detail" data-test="bout-detail"><b>{shown.surged ? `⚡ ${shown.name}` : shown.name}:</b> {explain(shown, bout.them.name)}{shown.blocked ? ` Now: ${blockedText(shown)}.` : ''}</p>}
        </>
      )}
      {deck === 'stalls' && (
        <div className="bout-squad" role="group" aria-label="Your stall squad" data-test="bout-squad">
          {party.map((p) => {
            const pctHp = p.maxHp ? Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) : 0;
            const disabled = p.active || p.fainted || !canSwapSquad;
            return (
              <button key={p.slot} type="button" className={`bout-squad-card${p.active ? ' active' : ''}${p.fainted ? ' fainted' : ''}`} disabled={disabled}
                onClick={() => { setMine([`swap:${p.slot}`]); onLine([`swap:${p.slot}`], { swap: p.slot, act: true }); setDeck('fight'); }}
                data-test={`bout-swap-${p.slot}`}>
                <SquadIcon species={p.species} level={p.level} style={p.style} />
                <span className="bout-squad-meta">
                  <b>{p.name}</b>
                  <small>Lv {p.level} <TypeChip type={typeOf(p.species)} small />{!bout.dark && p.matchup && p.matchup.tone !== 'even' && <em className={`bout-eff ${p.matchup.tone}`}>{p.matchup.label}</em>}</small>
                  <span className="barn-bar hp"><i style={{ width: `${pctHp}%` }} /></span>
                  <small className="num">{p.fainted ? 'Fainted' : p.active ? 'Active' : `${p.hp}/${p.maxHp} HP`}</small>
                </span>
              </button>
            );
          })}
          {!canSwapSquad && <p className="small muted bout-squad-note">{'A bout is one bug each. A Grudge Match brings more.'}</p>}
        </div>
      )}
      {deck === 'bag' && (
        <div className="bout-bag" data-test="bout-bag">
          <div className="bout-bag-row">
            <div>
              <b>🍱 {bout.bag?.lunch ? bout.bag.lunch.name : 'No packed lunch'}</b>
              <p className="small muted">{bout.bag?.lunch ? `Auto-eats below half health for +${bout.bag.lunch.healHp} HP (${bout.bag.lunch.healPct}%).` : 'Feed a General Store meal before fighting to pack a lunch.'}</p>
            </div>
          </div>
          {bout.wild && <p className="small muted">🏺 Specimen Jars: <b>{bout.jarsHave ?? 0}</b> carried — knock out {bout.them.name} first, then chuck a jar.</p>}
        </div>
      )}
      {deck !== 'fight' && bout.trait && <p className="small muted bout-trait"><b>{bout.trait.name}.</b> {bout.trait.description}</p>}
      </div>
    </div>
  );
}

export default function Bout({ bout, replay = false, nonModal = false, reduced, sound, onSound, onClose, onKillDecided = null, onLeave, onLine, onForfeit, onJar, onSparAct, onSparReset, onSparNext, onInspectMove, closeLabel = 'Back to the stall' }) {
  const plan = useMemo(() => planBout(bout), [bout]);
  const ref = useRef(null), dialog = useRef(null), closeButton = useRef(null);
  // The fight's own clock: `vt` advances with the page's frames, `rate` times as fast when fast-forwarding a replay.
  const clock = useRef({ vt: 0, last: 0, rate: 1 });
  const [fast, setFast] = useState(false);
  useEffect(() => { clock.current.rate = fast ? FAST : 1; }, [fast]);
  const now = useRef({ plan, bout }); now.current = { plan, bout };
  const [pos, setPos] = useState(() => (reduced && !plan.open ? { i: plan.beats.length, phase: 'done' } : { i: -1, phase: 'intro' }));
  const [forcedShow, setForcedShow] = useState(null);
  useEffect(() => {
    const tick = () => {
      const v = typeof window !== 'undefined' ? window.__steezeShow || null : null;
      setForcedShow((cur) => (cur === v ? cur : v));
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, []);
  const [quit, setQuit] = useState(false);
  const [killBusy, setKillBusy] = useState(false);
  const [killDone, setKillDone] = useState(null);
  const [showMath, setShowMath] = useState(false);
  const [toss, setToss] = useState(null); // a jar in the air, rocking, shut or burst open
  const [factsDismissed, setFactsDismissed] = useState(false);
  const [localSound, setLocalSound] = useState(() => (typeof sound === 'boolean' ? sound : readStoredSound()));
  useEffect(() => {
    if (typeof sound !== 'boolean') setSound(localSound);
  }, [sound, localSound]);
  const soundActive = typeof sound === 'boolean' ? sound : localSound;
  const handleSoundToggle = onSound || (() => setLocalSound((prev) => writeStoredSound(!prev)));
  const done = pos.phase === 'done', live = !!bout.live;
  // the line the fight opened at (your chance): named on the favourite's side, on neither when it is even
  const mine = Math.round((bout.line ?? 0.5) * 100), fav = mine === 50 ? -1 : mine > 50 ? 0 : 1;
  const skip = () => { clock.current.vt = plan.total + 1; };
  // Open the ring before the catch card, including when a finished catch arrives on reconnect.
  useLayoutEffect(() => {
    if (nonModal) return undefined;
    const el = dialog.current; el.showModal();
    return () => el.close();
  }, [nonModal]);
  useEffect(() => { if (done) closeButton.current?.focus(); }, [done]);
  useEffect(() => {
    const c = ref.current; if (!c) return undefined;
    const fx = { parts: [], fired: new Set() };
    let id = 0, drawn = '', waitTime = 0, paint = true, context, watchedLive = false;
    let width = c.clientWidth, height = c.clientHeight;
    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    resize.observe(c);
    const ck = clock.current; ck.vt = 0; ck.last = performance.now();
    const frame = (at) => {
      const { plan: p, bout: b } = now.current; // a live fight grows: always the latest plan, on the same clock
      ck.vt += Math.max(0, at - ck.last) * ck.rate; ck.last = at;
      watchedLive ||= p.open;
      const t = reduced ? p.total + 1 : boutPlayhead(p, ck.vt, watchedLive);
      if (!reduced) {
        if (t > ck.vt) fx.parts.length = 0; // leave particles from skipped blows behind
        waitTime += Math.max(0, ck.vt - t); // idle motion continues while the fight waits for its next move
        ck.vt = t;
      }
      const loc = locate(p, t);
      setPos((q) => (q.i === loc.i && q.phase === loc.phase ? q : { i: loc.i, phase: loc.phase }));
      id = requestAnimationFrame(frame);
      if (!paint || !width || !height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(width * dpr)), H = Math.max(1, Math.round(height * dpr));
      const key = `${W}x${H}:${p.beats.length}:${p.open}`;
      if (reduced && drawn === key) return;
      try {
        if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        context ??= c.getContext('2d');
        if (!context) return;
        context.setTransform(1, 0, 0, 1, 0, 0);
        drawBout(context, { W, H, bout: b, plan: p, t, waitTime, reduced, fx });
        drawn = key;
      } catch (error) {
        paint = false; // a canvas failure should leave fight controls and the verdict usable
        console.error('Could not draw the bug fight.', error);
      }
    };
    id = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(id); resize.disconnect(); };
  }, [reduced]);

  const beat = pos.i >= 0 && pos.i < plan.beats.length ? plan.beats[pos.i] : null;
  const maxHp = (beat?.maxHp || bout.maxHp || [100, 100]);
  const landed = beat ? pos.phase === 'land' : pos.i >= plan.beats.length;
  // who stands in each corner on this beat: a squad tag-in swaps the bug drawn and named
  const fighters = landed ? (beat?.fighters || [bout.you, bout.them]) : (beat?.fighters && pos.i >= 0 ? (plan.beats[pos.i - 1]?.fighters || bout.startFighters || [bout.you, bout.them]) : (bout.startFighters || [bout.you, bout.them]));
  useEffect(() => {
    if (pos.phase === 'intro') { sfx.intro(); announce('intro'); if (bout.you?.style?.shiny || bout.them?.style?.shiny) setTimeout(() => sfx.shiny?.(), 750); }
    else if (beat && pos.phase === 'charge') sfx.charge(beat.r.tier);
    else if (beat && pos.phase === 'act' && beat.kind === 'attack') {
      const styleSnd = STYLES[styleOf(fighters[beat.r.by]?.species)].sound;
      sfx[styleSnd]?.();
      if (beat.anim && beat.anim !== styleSnd) sfx[beat.anim]?.();
    }
    else if (beat && pos.phase === 'land') { landSound(beat); if (beat.r.critical) announce('crit', false); }
    else if (pos.phase === 'finish') { if (plan.ending === 'forfeit') sfx.towel(); else if (plan.ending === 'ko') sfx.ko(); else sfx.bell(); }
    // Music runs from the first blow to the last, and follows the sound switch.
    if (['charge', 'act', 'land'].includes(pos.phase) || (pos.phase === 'wait' && plan.beats.length)) music.start(); else music.stop();
  }, [pos.i, pos.phase]);
  useEffect(() => () => { music.stop(); announce.stop(); }, []);
  useEffect(() => {
    if (!done) return undefined;
    announce(bout.result === 'won' || bout.result === 'lost' ? bout.result : 'draw');
    if (bout.result === 'lost') { sfx.sulk(); return undefined; }
    if (bout.result !== 'won') { sfx.bell(); return undefined; }
    sfx.fanfare(); const id = setTimeout(() => voice(BY_ID[bout.you.species]?.voice), 1100);
    return () => clearTimeout(id);
  }, [done]);

  const shown = beat ? (landed ? beat.r : bout.rounds[pos.i - 1]) : landed ? bout.rounds[bout.rounds.length - 1] : null;
  const hp = shown ? shown.hp : bout.startHp || maxHp;
  const fainted = !replay && !bout.spar && (bout.healthAfter === 0 || bout.over?.bug?.fainted);
  const legendary = bout.rarity === 4; // the wild bug in the other corner is one of a kind

  const jarred = bout.over?.reason === 'jarred';
  const showFacts = shouldShowCatchFacts({ reason: bout.over?.reason, replay, dismissed: factsDismissed, tossing: !!toss });
  const status = beat ? (landed ? beat.after : beat.before) : pos.phase === 'wait' && plan.beats.length ? plan.beats[plan.beats.length - 1].after : null;
  const shownIdx = shown ? bout.rounds.indexOf(shown) : -1;
  const snackUsed = shownIdx >= 0 && bout.rounds.slice(0, shownIdx + 1).some((r) => r.type === 'snack');
  const sparCoach = bout.spar?.coach;
  const sparMath = bout.spar?.math;
  const payment = bout.stake > 0 ? bout.result === 'won' ? `${money(bout.payout)} paid · ${money(bout.net, { sign: true })} profit` : bout.result === 'lost' ? `${money(bout.stake)} stake lost` : `${money(bout.stake)} stake refunded` : 'No money at stake.';
  const content = (
    <dialog ref={dialog} open={nonModal || undefined} aria-modal={nonModal ? 'true' : undefined} className={`bout${live ? ' live' : ''}${legendary ? ' legendary' : ''}${done && bout.rage && !reduced ? ' raging' : ''}`} data-test="bout" data-kind={bout.kind || 'barn'} data-live={live ? '1' : '0'} data-result={bout.result} data-done={done ? '1' : '0'} aria-label={replay ? 'Bug fight replay' : 'Bug fight'} onCancel={(e) => { e.preventDefault(); if (!live) onClose(); }}>
      <div className="bout-top">
        {fighters.map((c, i) => {
          const hidden = i === 1 && bout.dark && live; // too dark to see how hurt it is
          const pct = hidden ? 100 : Math.max(0, Math.min(100, (hp[i] / maxHp[i]) * 100));
          const sq = bout.partyCounts?.[i];
          return (
            <div key={i} className={`bout-side s${i}`}>
              <b>{c.name}</b><span className="small muted">{sq && sq.total > 1 ? <span className="bout-pips" aria-label={`${sq.alive} of ${sq.total} standing`}>{'●'.repeat(sq.alive)}{'○'.repeat(Math.max(0, sq.total - sq.alive))}</span> : null}{i === 1 && legendary ? <em className="bout-legend" data-test="bout-legendary">✦ legendary</em> : null}{c.wild ? 'wild · ' : c.stray ? 'stray · ' : ''}{c.owner ? `${c.owner} · ` : ''}Lv {c.level} <TypeChip type={typeOf(c.species)} small /></span>
              <div className={`barn-bar hp ${hidden ? 'dark' : pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}`} role="progressbar" aria-label={hidden ? `${c.name} health: too dark to see` : `${c.name} health`} aria-valuemin={0} aria-valuemax={maxHp[i]} aria-valuenow={hidden ? undefined : hp[i]}>
                <b className="ghost" style={{ width: `${pct}%` }} /><i style={{ width: `${pct}%` }} />
              </div>
              <span className="small num bout-hp">{hidden ? <span data-test="bout-dark">?? / {maxHp[i]} HP · too dark to see</span> : <>{hp[i]} / {maxHp[i]} HP</>}{live && bout.gritMax && (c.species !== 'steeze' || (c.evo || c.style?.evo || 0) >= 1) && <span className={`bout-grit${(bout.grit?.[i] || 0) >= bout.gritMax ? ' full' : ''}`} data-test={i === 0 ? 'bout-grit' : 'bout-grit-foe'} title="Grit: fills on hits taken, counters, and interrupts">⚡{'●'.repeat(bout.grit?.[i] || 0)}{'○'.repeat(Math.max(0, (bout.gritMax || 3) - (bout.grit?.[i] || 0)))}</span>}{fav === i && !(bout.dark && live) && bout.format !== 'challenge' && <span className="bout-fav" data-test="bout-favoured">favoured {i ? 100 - mine : mine}%</span>}{live && edge(typeOf(c.species), typeOf(fighters[1 - i].species)) > 0 && <em className="bout-chip edge" data-test="bout-edge">type edge</em>}{i === 0 && c.lunch && !snackUsed && <em className="bout-chip lunch" data-test="bout-lunch">🍱 +{c.lunch.heal}% HP</em>}{STATUS.filter(([k]) => status?.[i][k]).map(([k, label]) => <em key={k} className={`bout-chip ${k}`}>{typeof label === 'function' ? label(status[i][k]) : label}</em>)}</span>
            </div>
          );
        })}
      </div>
      <div className={`bout-ring${toss && ['wobble', 'pause', 'held'].includes(typeof toss === 'object' ? toss.phase : toss) ? ' jar-zoom' : ''}${toss && (typeof toss === 'object' ? toss.phase : toss) === 'miss' ? ' miss-swing' : ''}`}>
        <canvas ref={ref} className="barn-canvas" data-test="bout-canvas" />
        <div className="bout-fx" aria-hidden="true">
          {(() => {
            const forced = forcedShow;
            const move = forced || ((beat?.kind === 'flourish' || beat?.r?.effect === 'flourish') && beat.r.flourish);
            return move && move !== 'pose' ? <SteezeShow key={String(move)} move={move} /> : null;
          })()}
          {pos.phase === 'intro' && (
            <div className="bout-vs">
              {fighters.map((f, i) => <div key={i} className={`bout-plate s${i}`}><b>{f.name}</b><small><span>{BY_ID[f.species]?.name}</span><span>{TYPES[typeOf(f.species)]?.name || STYLES[styleOf(f.species)].name} · Lv {f.level}</span></small></div>)}
              <strong className="bout-vs-mark">VS</strong>
              <strong className="bout-stamp bout-fight">FIGHT!</strong>
            </div>
          )}
          {beat?.special && !landed && <div key={`s${pos.i}`} className={`bout-super s${beat.r.by}${beat.r.tier >= 3 || beat.r.surged ? ' cap' : ''}${pos.phase === 'act' ? ' go' : ''}`} style={{ '--fx': MOVE_TYPES[beat.r.moveType]?.color || EFFECT_COLOR[beat.r.effect] }}><small>{fighters[beat.r.by].name}</small><strong>{beat.r.ability}</strong></div>}
          {beat?.r?.traits?.map((tr, k) => <div key={`tr-${pos.i}-${tr.by}-${k}`} className={`bout-ability s${tr.by}`} data-test="bout-trait-pop"><small>{fighters[tr.by]?.name}</small><strong>⚡ {tr.name}</strong></div>)}
          {beat?.r.critical && landed && <strong key={`c${pos.i}`} className="bout-stamp crit">CRITICAL!</strong>}
          {pos.phase === 'finish' && <strong className="bout-stamp end">{jarred ? 'CAUGHT!' : plan.ending === 'forfeit' ? 'TOWEL!' : plan.ending === 'ko' ? 'K.O.' : 'TIME!'}</strong>}
        </div>
        {toss && <Toss toss={toss} />}
        {done && bout.rage && <div className={`bout-rage${reduced ? ' still' : ''}`} role="alert" data-test="bout-rage"><strong>ROID RAGE</strong><span>{bout.you.name} saw red</span><small>The {bout.rage.killed} is not getting up. Ever.</small></div>}
        {done && bout.jar && onJar && <Jar jar={bout.jar} jarOptions={bout.jarOptions} yours={bout.yours} level={bout.them.level} onJar={onJar} setToss={setToss} reduced={reduced} />}
      </div>
      <div className="bout-line" aria-live="polite" data-test="bout-line">{done ? <>
        <b>{bout.verdict || verdictLine(bout)}</b>
        {bout.stake !== undefined && <p className="bout-payment" data-test="bout-payment">{payment}</p>}
        {bout.spoils?.length > 0 && <p className="bout-payment" data-test="bout-spoils">{bout.spoils.join(' · ')}</p>}
        {bout.xpEarned !== undefined && <p className="bout-xp">{replay ? `This bout awarded ${bout.xpEarned} XP.` : `+${bout.xpEarned} battle XP`}{bout.levelAfter > bout.levelBefore && <> · {replay ? 'Reached' : 'Level up!'} level {bout.levelAfter}</>}</p>}
        {!replay && !fainted && hp[0] > 0 && hp[0] < maxHp[0] && <p className="small muted">{bout.carry != null ? `${bout.you.name} takes ${bout.carry}% health into the next round.` : `${bout.you.name} finishes on ${hp[0]}/${maxHp[0]} HP.`}</p>}
        {bout.pot > 0 && <p className="bout-payment">{money(bout.pot)} pot</p>}
        {replay && <p className="small muted">{bout.you.owner ? 'Seen from the rafters. No XP, no money.' : 'Replay only. No extra XP or money.'}</p>}
      </> : quit ? (bout.wild ? `Run, and it keeps the tunnel. ${bout.you.name} keeps ${hp[0]}/${maxHp[0]} HP.` : `Throw in the towel? Counts as a loss${bout.stake > 0 ? ` (${money(bout.stake)} stake lost)` : ''}, and ${bout.you.name} walks out on ${hp[0]}/${maxHp[0]} HP instead of fainting.`) : bout.spar ? (shown ? shown.line : (bout.openingLine || introLine(bout))) : <RoundLog plan={plan} pos={pos} opening={bout.openingLine || introLine(bout)} />}</div>
      {bout.spar && sparCoach && (
        <div className={`spar-coach${sparCoach.done ? ' done' : ''}`} role="status" data-test="spar-coach">
          <span><b>Coach Pugh:</b> {sparCoach.text}</span>
          {sparCoach.done && onSparNext && <button type="button" className="btn small" onClick={onSparNext} data-test="spar-next">Next drill →</button>}
        </div>
      )}
      {bout.spar && showMath && sparMath && (
        <div className="spar-math small" data-test="spar-math">
          <div><b>Favoured % ({mine}%):</b> {sparMath.favouredIncludes}</div>
          <div><b>Level &amp; Stats:</b> {sparMath.levelLine}</div>
          <div><b>Type &amp; Dodge:</b> {sparMath.edgeLine} · {sparMath.dodgeLine}</div>
          <div><b>Active Bonuses:</b> {sparMath.bonuses.join(' · ')}</div>
        </div>
      )}
      {live && bout.tell && !quit && <p className="bout-tell" role="status" data-test="bout-tell">{bout.tell}</p>}
      {live && bout.moves && !quit && <Moves bout={bout} resolving={['intro', 'charge', 'act', 'land'].includes(pos.phase)} onLine={onLine} onForfeit={onForfeit} quit={quit} setQuit={setQuit} onSparAct={onSparAct} onInspectMove={onInspectMove} />}
      {live && bout.moves && quit && (
        <div className="bout-panel" data-test="bout-panel">
          <div className="bout-acts">
            <button className="btn small" onClick={() => setQuit(false)}>Fight on</button>
            <button className="btn ghost small" onClick={() => { setQuit(false); onForfeit(); }} data-test="bout-forfeit">{bout.wild ? 'Give up' : 'Towel in'}</button>
          </div>
        </div>
      )}
      <div className="bout-acts">
        <button className="btn ghost small" onClick={handleSoundToggle} aria-pressed={soundActive} aria-label="Fight sounds" title="Fight sounds" data-test="bout-sound">{soundActive ? '🔊' : '🔈'}</button>
        {bout.spar && sparMath && <button type="button" className={`btn small${showMath ? ' on' : ' ghost'}`} aria-pressed={showMath} onClick={() => setShowMath(!showMath)} data-test="spar-math-toggle">Math</button>}
        {bout.spar && onSparReset && <button type="button" className="btn ghost small" onClick={onSparReset} data-test="spar-reset">{bout.spar.drill ? 'Reset drill' : 'Restart spar'}</button>}
        {!done && !live && <button className={`btn small${fast ? ' on' : ' ghost'}`} onClick={() => setFast(!fast)} aria-pressed={fast} data-test="bout-fast">⏩ {FAST}× speed</button>}
        {!done && !live && <button className="btn ghost small" onClick={skip} data-test="bout-skip">Skip to the end</button>}
        {bout.spar && live && <button type="button" className="btn ghost small" onClick={onClose} data-test="spar-end">End spar</button>}
        {!bout.spar && live && !quit && (onLeave || !onForfeit) && <button className="btn ghost small" onClick={onLeave || onClose} data-test="bout-leave">Leave it to {bout.you.name}</button>}
        {!bout.spar && live && onForfeit && !bout.moves && !quit && <button className="btn ghost small" onClick={() => setQuit(true)} data-test="bout-run">{bout.wild ? 'Run' : 'Throw in towel'}</button>}
        {!bout.spar && live && !bout.moves && quit && <><button className="btn small" onClick={() => setQuit(false)}>Fight on</button><button className="btn ghost small" onClick={() => { setQuit(false); onForfeit(); }} data-test="bout-forfeit">{bout.wild ? 'Give up' : 'Towel in'}</button></>}
        {done && (() => {
          const kp = bout.killPrompt || bout.over?.killPrompt || null;
          if (!kp) return null;
          const status = killDone?.decision || kp.status;
          if (status === 'pending') {
            const decide = async (decision) => {
              if (killBusy) return;
              setKillBusy(true);
              try {
                const res = await api('POST', '/barn/kill-decision', { fightId: kp.fightId, decision });
                setKillDone(res);
                onKillDecided?.(res);
              } catch { /* ignore */ } finally { setKillBusy(false); }
            };
            return (
              <div className="steeze-kill-prompt bout-kill-prompt" role="alertdialog" aria-label="Kill defeated bug" data-test="steeze-kill-prompt">
                <div className="steeze-kill-copy">
                  <strong>Do you want to kill their bug?</strong>
                  <span className="small">{kp.killerBugName} defeated {kp.victimName}&apos;s {kp.victimBugName}.</span>
                </div>
                <div className="steeze-kill-acts">
                  <button type="button" className="btn small steeze-kill-btn" data-test="steeze-kill-btn" disabled={killBusy} onClick={() => decide('kill')}>Kill</button>
                  <button type="button" className="btn small ghost" data-test="steeze-spare-btn" disabled={killBusy} onClick={() => decide('spare')}>Spare</button>
                </div>
              </div>
            );
          }
          if (status === 'killed' || status === 'spared' || status === 'expired') {
            return (
              <p className="steeze-kill-result small" role="status" data-test="steeze-kill-result">
                {status === 'killed' ? `${kp.victimBugName} has been killed.` : status === 'spared' ? `You spared ${kp.victimBugName}.` : `Time expired — ${kp.victimBugName} was spared.`}
              </p>
            );
          }
          return null;
        })()}
        {done && fainted && <button className="btn small bout-center" onClick={() => { onClose(); navigate(bout.kind === 'circuit' ? '/barn/center?from=circuit' : '/barn/center'); }} data-test="bout-fainted">{bout.you.name} fainted — visit the Bug Center →</button>}
        {done && bout.spar && sparCoach?.done && onSparNext && <button type="button" className="btn small" onClick={onSparNext} data-test="spar-next-done">Next drill →</button>}
        {done && <button ref={closeButton} className={`btn small${fainted ? ' ghost' : ''}`} onClick={onClose} data-test="bout-close">{bout.spar ? 'Back to Spar' : fainted ? 'Later' : closeLabel}</button>}
      </div>
      {showFacts && <FactCard species={bout.them.species} bug={{ ...bout.them, ...(bout.over?.shiny ? { shiny: true, style: { ...(bout.them?.style || {}), shiny: true } } : {}) }} caught nonModal={nonModal} renameId={bout.over?.caughtId} caughtJar={bout.over?.caughtJar} name={bout.over?.caught || bout.them.name} onClose={() => setFactsDismissed(true)} reduced={reduced} />}
    </dialog>
  );
  return nonModal ? <div className="m-modal-backdrop" onKeyDown={(e) => { if (e.key === 'Escape' && !live) { e.preventDefault(); e.stopPropagation(); onClose(); } }}>{content}</div> : content;
}
