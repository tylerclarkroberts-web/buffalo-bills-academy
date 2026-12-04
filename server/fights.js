// Live fights. The Barn and the mine both hand two fighters here and get the same fight back: one action per beat,
// each bug using the move its owner lined up (up to three ahead) or its own pick. Nobody is waited on: an owner who
// is not looking just gets their bug's picks, and a fight nobody is watching runs straight to the end.
// Memory only. What a fight costs or pays is its starter's business (`onFinish`); a restart ends it unpaid.
import { startBout, stepBout, nextMove, cooldowns, odds, line, tellDue, intentOf, armBluff, canSwap, GRIT_MAX } from './engine/bout.js';
import { traitFor } from './engine/bug-combat.js';
import { matchupTag, squadMatchupTag } from './engine/bug-types.js';

export const FIGHT = {
  queueMax: 3,
  introMs: 5600,   // the ring's entrance (2.6 s) and a moment to look at your moves
  basicMs: 3800,   // a plain strike played out, plus a breath to change your mind
  specialMs: 4600,
  critMs: 900,
  tickMs: 1600,    // a venom tick, a bombardier's pop or a packed lunch, shown as its own beat
  watchMs: 6000,   // an owner not heard from in this long is not watching
  lockMs: 800,     // final-beat lock-in when both corners are actively coached
  keepMs: 60000,   // a finished fight stays readable for a minute
  shotClockMs: 15000, // watched PvP turn timer before auto-picking
  soloClockMs: 25000, // solo / PvE turn timer in the interactive command menu
  animIntroMs: 2600,
  animBasicMs: 2100,
  animSpecialMs: 2700,
  animTickMs: 800,
};

export class Fights {
  constructor({ now }) { this.now = now; this.live = new Map(); this.of = new Map(); }

  /** `players` are the two owners' ids (null for nobody); `fighters` the two bugs as the engine takes them. `bugs` names each
   *  owner's bug by `bornAt` (null for a loaner, a wild bug or a trainer's): its health is kept when the fight ends (`onEnd`). */
  start({ id, kind, players, fighters, seed, watching = [], onFinish, bugs = [null, null], squadEnabled = [false, false] }) {
    const now = this.now();
    const S = startBout(...fighters, seed);
    const cleanFighters = fighters.map((f) => { const { party: _p, ...rest } = f || {}; return rest; });
    // `line` is side 0's chance as the two walked in; whoever started the fight may stake and pay by it
    const fight = { id, kind, players, fighters: cleanFighters, startFighters: cleanFighters.map((f) => ({ ...f })), line: line(...fighters), S,
      queue: [[], []], seen: players.map(p => (watching.includes(p) ? now : 0)), turnMode: [false, false], commitNext: [false, false],
      squadEnabled: [...squadEnabled], animUntil: now + FIGHT.animIntroMs, nextAt: now + FIGHT.introMs, over: null, onFinish, bugs };
    this.live.set(id, fight);
    for (const p of players) if (p) this.of.set(p, id);
    this.onStart?.(fight); // the Barn's Bugdex: both owners have now met both bugs
    return fight;
  }
  syncActiveFighters(fight) {
    const S = fight.S;
    let changed = false;
    for (const k of [0, 1]) {
      const slot = S.active?.[k] ?? 0, entry = S.party?.[k]?.[slot];
      if (!entry) continue;
      const nextF = { ...entry.state.c, party: undefined };
      if (fight.fighters[k]?.species !== nextF.species || fight.fighters[k]?.name !== nextF.name) changed = true;
      fight.fighters[k] = nextF;
      if (entry.bornAt != null) fight.bugs[k] = entry.bornAt;
    }
    if (changed) this.onStart?.(fight);
  }
  get(id) { return this.live.get(id) || null; }
  /** The unfinished fight this player's bug is in, if any. */
  fightOf(playerId) { const f = this.live.get(this.of.get(playerId)); return f && !f.over ? f : null; }
  sideOf(fight, playerId) { return fight.players.indexOf(playerId); }
  /** Side `i`'s chance by the line the fight opened at. */
  lineOf(fight, i) { return i ? (100 - Math.round(fight.line * 100)) / 100 : fight.line; }

  /** Whether `side` has an active human coach right now. */
  watchedBy(fight, side, now = this.now()) {
    return Boolean(fight.players[side] && now - fight.seen[side] <= FIGHT.watchMs);
  }

  /** Line up moves, swap to another squad bug (`swap`), or eat a packed lunch (`snack`). Passing `act: true` triggers immediate turn execution once the current beat animates. */
  line(fight, playerId, moves, opts = {}) {
    const i = this.sideOf(fight, playerId);
    if (i < 0 || fight.over) return false;
    const now = this.now(), S = fight.S;
    if (opts?.swap !== undefined && opts?.swap !== null) {
      const slot = Number(opts.swap);
      if (!fight.squadEnabled?.[i] || !canSwap(S, i, slot)) return false;
      moves = [`swap:${slot}`];
      opts = { ...opts, act: true };
    } else if (opts?.snack) {
      const sideState = S.side[i];
      if (!sideState?.lunch || sideState.ate || S.hp[i] >= S.maxHp[i]) return false;
      moves = ['snack'];
      opts = { ...opts, act: true };
    }
    if (opts?.bluff) {
      const ok = armBluff(fight.S, i);
      if (!ok && moves === undefined) return false;
    } else if (moves === undefined) {
      return false;
    }
    if (moves !== undefined) {
      const known = new Set([...fight.S.side[i].moves.filter(m => m.unlocked).map(m => m.id), ...fight.S.side[i].coachMoves.map(m => m.id)]);
      const valid = (id) => typeof id === 'string' && (known.has(id)
        || (id.startsWith('surge:') && known.has(id.slice(6)))
        || (fight.squadEnabled?.[i] && id.startsWith('swap:') && canSwap(S, i, Number(id.slice(5))))
        || (id === 'snack' && !!S.side[i].lunch && !S.side[i].ate && S.hp[i] < S.maxHp[i]));
      if (!Array.isArray(moves) || moves.length > FIGHT.queueMax || moves.some(id => !valid(id))) return false;
      const foeWatched = this.watchedBy(fight, 1 - i, now);
      const locked = foeWatched && fight.S.by === i && fight.nextAt - now <= FIGHT.lockMs;
      if (locked) {
        const head = fight.queue[i][0] || nextMove(fight.S, i).id;
        fight.queue[i] = [head, ...moves.filter((m, idx) => !(idx === 0 && m === head))].slice(0, FIGHT.queueMax);
      } else {
        fight.queue[i] = [...moves];
      }
      fight.S.queued[i] = fight.queue[i][0] || null;
    }
    fight.seen[i] = now;
    if (opts?.act) {
      fight.turnMode[i] = true;
      const foeWatched = this.watchedBy(fight, 1 - i, now);
      const locked = foeWatched && fight.S.by === i && fight.nextAt - now <= FIGHT.lockMs;
      if (!locked && fight.S.by === i) {
        if (now >= fight.animUntil) this.advance(fight);
        else { fight.commitNext[i] = true; fight.nextAt = Math.min(fight.nextAt, fight.animUntil); }
      }
    }
    return true;
  }

  advance(fight) {
    const S = fight.S, acting = S.by, now = this.now();
    if (fight.commitNext) fight.commitNext[acting] = false;
    S.allowKoSwap = [0, 1].map((s) => !!(fight.squadEnabled?.[s] && fight.turnMode?.[s] && this.watchedBy(fight, s, now)));
    const events = stepBout(S, fight.queue[acting].shift());
    this.syncActiveFighters(fight);
    S.queued = [fight.queue[0][0] || null, fight.queue[1][0] || null];
    const animMs = events.reduce((ms, e) => ms + (e.effect === 'swap' ? 920 : e.type !== 'move' ? FIGHT.animTickMs : (e.moveId === 'basic' ? FIGHT.animBasicMs : FIGHT.animSpecialMs) + (e.critical ? 450 : 0)), 0);
    const legacyMs = events.reduce((ms, e) => ms + (e.type !== 'move' ? FIGHT.tickMs : (e.moveId === 'basic' ? FIGHT.basicMs : FIGHT.specialMs) + (e.critical ? FIGHT.critMs : 0)), 0);
    fight.animUntil = now + animMs;
    const anyTurn = fight.turnMode?.some((on, s) => on && this.watchedBy(fight, s, now));
    if (!S.over && anyTurn) {
      const nextBy = S.by, nextWatchedHuman = !!(fight.players[nextBy] && fight.turnMode[nextBy] && this.watchedBy(fight, nextBy, now));
      if (nextWatchedHuman) {
        const foeWatched = this.watchedBy(fight, 1 - nextBy, now);
        fight.nextAt = fight.commitNext?.[nextBy] ? fight.animUntil : fight.animUntil + (foeWatched ? FIGHT.shotClockMs : FIGHT.soloClockMs);
      } else {
        fight.nextAt = fight.animUntil;
      }
    } else {
      fight.nextAt = now + legacyMs;
    }
    if (S.over) this.finish(fight, S.winner);
  }
  /** `reason` is set when a fight is stopped from outside (a forfeit in the mine): the named side wins as it stands. */
  finish(fight, winner, reason = null) {
    if (fight.over) return;
    const now = this.now();
    fight.over = { at: now, winner, reason, watched: fight.seen.map(at => now - at <= FIGHT.watchMs) };
    for (const p of fight.players) if (p && this.of.get(p) === fight.id) this.of.delete(p);
    try { this.onEnd?.(fight); } catch { /* the Barn keeps its health; a hiccup there never blocks the settle */ }
    fight.onFinish?.(fight);
  }
  /** Called about once a second, and before any fight is read. */
  sweep() {
    const now = this.now();
    for (const [id, fight] of this.live) {
      if (fight.over) { if (now - fight.over.at > FIGHT.keepMs) this.live.delete(id); continue; }
      const watched = fight.seen.some(at => now - at <= FIGHT.watchMs);
      for (let guard = 0; !fight.over && (!watched || now >= fight.nextAt || (fight.commitNext?.[fight.S.by] && now >= fight.animUntil)) && guard < 80; guard++) this.advance(fight);
    }
  }

  /**
   * One owner's view, turned so they are side 0, in the shape the ring already replays. `have` is how many events the
   * page already holds; only the rest are sent.
   */
  view(fight, playerId, have = 0, opts = {}) {
    const i = Math.max(0, this.sideOf(fight, playerId)), mine = this.sideOf(fight, playerId) >= 0, S = fight.S, now = this.now();
    if (mine) fight.seen[i] = now;
    const turn = (pair) => (i ? [pair[1], pair[0]] : [...pair]);
    const from = Math.max(0, Math.min(S.rounds.length, Math.floor(Number(have)) || 0));
    const ready = cooldowns(S, i), foeWatched = mine && !fight.over && this.watchedBy(fight, 1 - i, now);
    if (mine && opts?.turnMode && !fight.over) {
      fight.turnMode[i] = true;
      if (S.by === i && !fight.commitNext?.[i]) {
        const cap = Math.max(fight.animUntil, now) + (foeWatched ? FIGHT.shotClockMs : FIGHT.soloClockMs);
        if (fight.nextAt < cap && S.turn === 0) fight.nextAt = Math.max(fight.nextAt, cap);
      }
    }
    const foeBluffed = !!S.side[1 - i].bluffArmed;
    const chance = mine && !fight.over ? odds(S, i, { coach: true, maskFoeQueue: foeWatched, foeBluffed }) : {}, winner = fight.over ? fight.over.winner : null;
    const surgeChance = mine && !fight.over && S.side[i].grit >= GRIT_MAX ? odds(S, i, { surge: true, coach: true, maskFoeQueue: foeWatched, foeBluffed }) : null;
    const jam = S.side[i].jam, jammed = jam && S.side[i].turn + 1 < jam.until ? jam.id : null; // the move the other bug has put out of reach, while it still is
    const dark = mine && fight.fighters[1 - i].rule === 'dark' && !fight.fighters[i].prizes?.includes('nightlight');
    const msLeft = Math.max(0, fight.nextAt - now), animLeftMs = Math.max(0, (fight.animUntil || 0) - now);
    const locked = !!(foeWatched && S.by === i && msLeft <= FIGHT.lockMs);
    const foeLocked = !!(foeWatched && S.by === 1 - i && msLeft <= FIGHT.lockMs);
    const rawIntent = !mine || fight.over || dark ? null : intentOf(S, 1 - i, { maskQueue: foeWatched, bluffed: foeBluffed });
    const intent = rawIntent ? (foeLocked ? { ...rawIntent, locked: true } : rawIntent) : null;
    const canBluff = !!(S.side[i].rarity === 2 && S.side[i].t !== 'steeze' && !S.side[i].c.plain);
    const mySp = fight.fighters[i]?.species, foeSp = fight.fighters[1 - i]?.species;
    const party = mine && S.party?.[i] ? S.party[i].map((entry) => ({
      slot: entry.slot, active: entry.slot === S.active[i],
      name: entry.fighter.name, species: entry.fighter.species, level: entry.fighter.level, evo: entry.fighter.evo || 0, style: entry.fighter.style || null,
      hp: entry.slot === S.active[i] ? S.hp[i] : entry.hp, maxHp: entry.maxHp, fainted: (entry.slot === S.active[i] ? S.hp[i] : entry.hp) <= 0,
      matchup: foeSp ? squadMatchupTag(entry.fighter.species, foeSp) : null,
    })) : undefined;
    const partyCounts = S.party ? turn([0, 1].map((s) => ({ total: S.party[s].length, alive: S.party[s].filter((e, k) => (k === S.active[s] ? S.hp[s] : e.hp) > 0).length }))) : undefined;
    const myLunch = S.side[i]?.lunch;
    const bag = mine ? { lunch: myLunch && !S.side[i].ate ? { name: myLunch.name, healPct: myLunch.heal, canEat: S.hp[i] < S.maxHp[i], healHp: Math.min(S.maxHp[i] - S.hp[i], Math.max(1, Math.round((S.maxHp[i] * myLunch.heal) / 100))) } : null } : undefined;
    return { id: fight.id, kind: fight.kind, live: !fight.over, you: fight.fighters[i], them: fight.fighters[1 - i],
      ...(fight.startFighters ? { startFighters: turn(fight.startFighters) } : {}),
      ...(party ? { party } : {}), ...(partyCounts ? { partyCounts } : {}),
      line: this.lineOf(fight, i), maxHp: turn(S.maxHp), startHp: turn(S.startHp),
      grit: turn([S.side[0].grit || 0, S.side[1].grit || 0]), gritMax: GRIT_MAX,
      from, rounds: S.rounds.slice(from).map(r => (i ? { ...r, by: 1 - r.by, hp: turn(r.hp), ...(r.maxHp ? { maxHp: turn(r.maxHp) } : {}) } : r)),
      result: !fight.over ? null : winner === null ? 'draw' : winner === i ? 'won' : 'lost',
      ...(fight.over?.reason ? { reason: fight.over.reason } : {}),
      ...(fight.over && fight.extra ? fight.extra : {}), // what the starter's settling added: a circuit fight's XP, verdict and spoils
      ...(mine && !fight.over && tellDue(S, 1 - i) ? { tell: fight.fighters[1 - i].tell } : {}), // a circuit leader's big move is next
      ...(dark ? { dark: true } : {}), // the page keeps the other bug's health to itself
      ...(mine && !fight.over ? { queue: fight.queue[i], next: nextMove(S, i, fight.queue[i][0]).id, yourTurn: S.by === i, msLeft, animLeftMs,
        ...(fight.turnMode?.[i] ? { turnMode: true } : {}),
        foeWatched, locked, ...(canBluff ? { bluff: { ready: !S.side[i].bluffUsed, active: !!S.side[i].bluffArmed } } : {}),
        intent, bag, ...(fight.squadEnabled?.[i] ? { canSwap: true } : {}),
        trait: traitFor(fight.fighters[i].species),
        moves: S.side[i].moves.filter(m => m.unlocked).map(m => ({ id: m.id, name: m.name, effect: m.effect, description: m.description, cooldown: m.cooldown, readyIn: ready[m.id], matchup: dark ? null : matchupTag(mySp, foeSp, m.effect), ...(m.id === jammed ? { jammed: true } : {}), ...chance[m.id] })),
        tactics: S.side[i].coachMoves.map(m => ({ id: m.id, name: m.name, effect: m.effect, description: m.description, cooldown: m.cooldown, readyIn: ready[m.id], coach: true, matchup: dark ? null : matchupTag(mySp, foeSp, m.effect), ...chance[m.id] })),
        ...(surgeChance ? { surge: surgeChance } : {}) } : {}) };
  }
}
