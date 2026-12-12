// Live simultaneous-round fights. The Barn and the mine hand two fighters here and get the same fight back:
// both sides lock one move per round, then act together by Priority + Speed. A corner whose owner has the fight open
// (`turnMode`) is waited for, up to `pickMs`; one that runs out, or whose owner pressed "Leave it" (`auto`), lets its
// bug pick until the owner picks a move again. Corners nobody steers (the CPU, an owner who never opened it) use their bug's pick.
// `autoSub`: a squad's next standing bug walks in after a knockout whoever is (or is not) steering. Without it only a
// corner picking by hand gets that. `hold`: round one waits up to `ms` for `side`'s owner to open the fight.
import { startBout, stepBout, nextMove, moveStates, odds, line, tellDue, canSwap, GRIT_MAX } from './engine/bout.js';
import { traitFor, LOADOUT_MAX } from './engine/bug-combat.js';
import { matchupTag, squadMatchupTag } from './engine/bug-types.js';

export const FIGHT = {
  queueMax: 1,
  introMs: 4200,
  basicMs: 3600,
  specialMs: 4400,
  critMs: 900,
  tickMs: 1600,
  watchMs: 6000,
  keepMs: 60000,
  pickMs: 5 * 60e3, // how long a round waits for an owner who is steering
  animIntroMs: 2600,
  animBasicMs: 2100,
  animSpecialMs: 2700,
  animTickMs: 800,
};

export class Fights {
  constructor({ now }) { this.now = now; this.live = new Map(); this.of = new Map(); this.ears = new Map(); }

  /** Hear about every change to a fight (a pick, a round, the end): the open ring re-fetches at once. Returns the unsubscribe. */
  listen(id, fn) {
    let set = this.ears.get(id); if (!set) this.ears.set(id, (set = new Set()));
    set.add(fn);
    return () => { set.delete(fn); if (!set.size && this.ears.get(id) === set) this.ears.delete(id); };
  }
  ping(fight) { for (const fn of this.ears.get(fight.id) || []) { try { fn(); } catch { /* a closed page */ } } }

  start({ id, kind, players, fighters, seed, watching = [], onFinish, bugs = [null, null], squadEnabled = [false, false], autoSub = false, hold = null, format = null }) {
    const now = this.now();
    const S = startBout(...fighters, seed);
    const cleanFighters = fighters.map((f) => { const { party: _p, ...rest } = f || {}; return rest; });
    const fight = {
      id, kind, players, fighters: cleanFighters, startFighters: cleanFighters.map((f) => ({ ...f })),
      line: line(...fighters), S, picked: [null, null],
      seen: players.map((p) => (watching.includes(p) ? now : 0)),
      turnMode: [false, false], auto: [false, false], commitReady: false,
      squadEnabled: [...squadEnabled], animUntil: now + FIGHT.animIntroMs, nextAt: now + FIGHT.introMs,
      over: null, onFinish, bugs, autoSub: !!autoSub, ...(format ? { format } : {}),
      hold: hold && hold.ms > 0 && players[hold.side] && !watching.includes(players[hold.side]) ? { side: hold.side, until: now + hold.ms, name: hold.name || null } : null,
    };
    this.live.set(id, fight);
    for (const p of players) if (p) this.of.set(p, id);
    this.onStart?.(fight);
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
  fightOf(playerId) { const f = this.live.get(this.of.get(playerId)); return f && !f.over ? f : null; }
  sideOf(fight, playerId) { return fight.players.indexOf(playerId); }
  lineOf(fight, i) { return i ? (100 - Math.round(fight.line * 100)) / 100 : fight.line; }
  watchedBy(fight, side, now = this.now()) { return Boolean(fight.players[side] && now - fight.seen[side] <= FIGHT.watchMs); }
  /** Is this corner's owner picking its moves? Rounds wait for them (up to `pickMs`). */
  steering(fight, side) { return Boolean(fight.players[side] && fight.turnMode[side]); }
  /** "Leave it to <bug>": its bug picks from now until the owner picks a move again. */
  leave(fight, playerId) {
    const i = this.sideOf(fight, playerId);
    if (i < 0 || fight.over) return false;
    fight.turnMode[i] = false; fight.auto[i] = true;
    if (!fight.picked[1 - i] && this.steering(fight, 1 - i)) { this.ping(fight); return true; } // still waiting on the other corner
    fight.nextAt = Math.min(fight.nextAt, Math.max(this.now(), fight.animUntil));
    this.ping(fight);
    return true;
  }

  /** Is round one still waiting for an owner? Lets the fight go the moment the wait runs out. */
  held(fight, now = this.now()) {
    if (!fight.hold) return false;
    if (now < fight.hold.until && !fight.over) return true;
    this.release(fight, now);
    return false;
  }
  release(fight, now = this.now()) {
    if (!fight.hold) return;
    fight.hold = null;
    if (fight.over) return;
    fight.animUntil = now + FIGHT.animIntroMs; fight.nextAt = now + FIGHT.introMs;
    this.ping(fight);
  }

  /** Lock in one move or squad swap (`swap`) for the current simultaneous round. */
  line(fight, playerId, moves, opts = {}) {
    const i = this.sideOf(fight, playerId);
    if (i < 0 || fight.over || opts?.bluff || opts?.snack) return false;
    const now = this.now(), S = fight.S;
    if (opts?.swap !== undefined && opts?.swap !== null) {
      const slot = Number(opts.swap);
      if (!fight.squadEnabled?.[i] || !canSwap(S, i, slot)) return false;
      moves = [`swap:${slot}`];
      opts = { ...opts, act: true };
    } else if (moves === undefined) {
      return false;
    }
    if (!Array.isArray(moves) || moves.length > FIGHT.queueMax) return false;
    const s = S.side[i];
    const unlockedIds = s.moves.filter((m) => m.unlocked).map((m) => m.id);
    const equippedSet = s.battle?.moves?.length ? new Set(s.battle.moves.filter((id) => unlockedIds.includes(id))) : new Set(unlockedIds);
    const valid = (id) => typeof id === 'string' && (
      equippedSet.has(id)
      || (id.startsWith('surge:') && equippedSet.has(id.slice(6)))
      || (fight.squadEnabled?.[i] && id.startsWith('swap:') && canSwap(S, i, Number(id.slice(5))))
    );
    if (moves.some((id) => !valid(id))) return false;
    fight.picked[i] = moves[0] || null; // an empty list takes the pick back while the other corner is still choosing
    S.queued[i] = fight.picked[i];
    fight.seen[i] = now;
    if (opts?.act) {
      fight.turnMode[i] = true; fight.auto[i] = false;
      if (this.held(fight, now)) { this.ping(fight); return true; } // locked in; nothing moves until the wait is over
      const bothReady = !this.steering(fight, 1 - i) || !!fight.picked[1 - i];
      if (bothReady) {
        if (now >= fight.animUntil) this.advance(fight);
        else { fight.commitReady = true; fight.nextAt = Math.min(fight.nextAt, fight.animUntil); }
      } else if (moves[0]) {
        try { this.onWaiting?.(fight, 1 - i); } catch { /* an alert never blocks a pick */ }
      }
    }
    this.ping(fight);
    return true;
  }

  advance(fight) {
    const S = fight.S, now = this.now();
    const [c0, c1] = fight.picked;
    // A steering corner with no pick ran out its clock: its bug takes over until its owner picks again.
    for (const s of [0, 1]) if (this.steering(fight, s) && !fight.picked[s]) { fight.turnMode[s] = false; fight.auto[s] = true; }
    fight.picked = [null, null];
    fight.commitReady = false;
    S.allowKoSwap = [0, 1].map((s) => !!(fight.squadEnabled?.[s] && (fight.autoSub || (fight.turnMode?.[s] && this.watchedBy(fight, s, now)))));
    const events = stepBout(S, c0 ?? undefined, c1 ?? undefined);
    this.syncActiveFighters(fight);
    S.queued = [null, null];
    const animMs = events.reduce((ms, e) => ms + (e.effect === 'swap' ? 920 : e.type !== 'move' ? FIGHT.animTickMs : (e.moveId === 'basic' ? FIGHT.animBasicMs : FIGHT.animSpecialMs) + (e.critical ? 450 : 0)), 0);
    const legacyMs = events.reduce((ms, e) => ms + (e.type !== 'move' ? FIGHT.tickMs : (e.moveId === 'basic' ? FIGHT.basicMs : FIGHT.specialMs) + (e.critical ? FIGHT.critMs : 0)), 0);
    fight.animUntil = now + animMs;
    if (!S.over && (this.steering(fight, 0) || this.steering(fight, 1))) {
      fight.nextAt = fight.animUntil + FIGHT.pickMs;
    } else {
      fight.nextAt = now + legacyMs;
    }
    if (S.over) this.finish(fight, S.winner);
    this.ping(fight);
  }

  finish(fight, winner, reason = null) {
    if (fight.over) return;
    const now = this.now();
    fight.over = { at: now, winner, reason, watched: fight.seen.map((at) => now - at <= FIGHT.watchMs) };
    for (const p of fight.players) if (p && this.of.get(p) === fight.id) this.of.delete(p);
    try { this.onEnd?.(fight); } catch { /* never blocks settle */ }
    fight.onFinish?.(fight);
    this.ping(fight);
  }

  sweep() {
    const now = this.now();
    for (const [id, fight] of this.live) {
      if (fight.over) { if (now - fight.over.at > FIGHT.keepMs) this.live.delete(id); continue; }
      if (this.held(fight, now)) continue;
      const watched = fight.seen.some((at) => now - at <= FIGHT.watchMs) || this.steering(fight, 0) || this.steering(fight, 1);
      for (let guard = 0; !fight.over && (!watched || now >= fight.nextAt || (fight.commitReady && now >= fight.animUntil)) && guard < 80; guard++) this.advance(fight);
    }
  }

  view(fight, playerId, have = 0, opts = {}) {
    const i = Math.max(0, this.sideOf(fight, playerId)), mine = this.sideOf(fight, playerId) >= 0, S = fight.S, now = this.now();
    if (mine) fight.seen[i] = now;
    if (mine && fight.hold?.side === i) this.release(fight, now); // the owner it was waiting for is here
    const held = this.held(fight, now);
    const turn = (pair) => (i ? [pair[1], pair[0]] : [...pair]);
    const from = Math.max(0, Math.min(S.rounds.length, Math.floor(Number(have)) || 0));
    const ready = moveStates(S, i), foeWatched = mine && !fight.over && this.watchedBy(fight, 1 - i, now);
    // Opening the fight puts its owner in charge (unless they left it to their bug): the round waits for their pick.
    if (mine && opts?.turnMode && !fight.over && !fight.turnMode[i] && !fight.auto[i]) {
      fight.turnMode[i] = true;
      if (!fight.commitReady && !held) fight.nextAt = Math.max(fight.nextAt, Math.max(fight.animUntil, now) + FIGHT.pickMs);
    }
    const foeSteers = mine && !fight.over && this.steering(fight, 1 - i);
    const chance = mine && !fight.over ? odds(S, i) : {}, winner = fight.over ? fight.over.winner : null;
    const surgeChance = mine && !fight.over && S.side[i].grit >= GRIT_MAX ? odds(S, i, { surge: true }) : null;
    const jam = S.side[i].jam, jammed = jam && S.side[i].turn + 1 < jam.until ? jam.id : null;
    const dark = mine && fight.fighters[1 - i].rule === 'dark' && !fight.fighters[i].prizes?.includes('nightlight');
    const msLeft = Math.max(0, fight.nextAt - now), animLeftMs = Math.max(0, (fight.animUntil || 0) - now);
    const locked = !!(mine && fight.picked[i] && (foeSteers || fight.commitReady || held));
    const foeReady = !!(foeSteers && fight.picked[1 - i]);
    const mySp = fight.fighters[i]?.species, foeSp = fight.fighters[1 - i]?.species;
    const s = S.side[i];
    const allMoveObjs = s.moves.filter((m) => m.unlocked);
    const activeIds = s.battle?.moves?.length ? s.battle.moves : allMoveObjs.map((m) => m.id).slice(0, LOADOUT_MAX);
    const activeMoves = activeIds.map((id) => allMoveObjs.find((m) => m.id === id)).filter(Boolean);
    const party = mine && S.party?.[i] ? S.party[i].map((entry) => ({
      slot: entry.slot, active: entry.slot === S.active[i],
      name: entry.fighter.name, species: entry.fighter.species, level: entry.fighter.level, evo: entry.fighter.evo || 0, style: entry.fighter.style || null,
      hp: entry.slot === S.active[i] ? S.hp[i] : entry.hp, maxHp: entry.maxHp, fainted: (entry.slot === S.active[i] ? S.hp[i] : entry.hp) <= 0,
      matchup: foeSp ? squadMatchupTag(entry.fighter.species, foeSp) : null,
    })) : undefined;
    const partyCounts = S.party ? turn([0, 1].map((k) => ({ total: S.party[k].length, alive: S.party[k].filter((e, idx) => (idx === S.active[k] ? S.hp[k] : e.hp) > 0).length }))) : undefined;
    const myLunch = s?.lunch;
    const bag = mine ? { lunch: myLunch && !s.ate ? { name: myLunch.name, healPct: myLunch.heal, healHp: Math.min(S.maxHp[i] - S.hp[i], Math.max(1, Math.round((S.maxHp[i] * myLunch.heal) / 100))) } : null } : undefined;
    return {
      id: fight.id, kind: fight.kind, ...(fight.format ? { format: fight.format } : {}), live: !fight.over,
      ...(held ? { hold: { msLeft: fight.hold.until - now, name: fight.hold.name } } : {}), you: fight.fighters[i], them: fight.fighters[1 - i],
      ...(fight.startFighters ? { startFighters: turn(fight.startFighters) } : {}),
      ...(party ? { party } : {}), ...(partyCounts ? { partyCounts } : {}),
      line: this.lineOf(fight, i), maxHp: turn(S.maxHp), startHp: turn(S.startHp),
      grit: turn([S.side[0].grit || 0, S.side[1].grit || 0]), gritMax: GRIT_MAX,
      from, round: (S.round || 0) + 1,
      rounds: S.rounds.slice(from).map((r) => (i ? {
        ...r, by: 1 - r.by, hp: turn(r.hp),
        ...(r.maxHp ? { maxHp: turn(r.maxHp) } : {}),
        ...(r.traits ? { traits: r.traits.map((tr) => ({ ...tr, by: 1 - tr.by })) } : {}),
      } : r)),
      result: !fight.over ? null : winner === null ? 'draw' : winner === i ? 'won' : 'lost',
      ...(fight.over?.reason ? { reason: fight.over.reason } : {}),
      ...(fight.over && fight.extra ? fight.extra : {}),
      ...(mine && !fight.over && tellDue(S, 1 - i) ? { tell: fight.fighters[1 - i].tell } : {}),
      ...(dark ? { dark: true } : {}),
      ...(mine && !fight.over ? {
        queue: fight.picked[i] ? [fight.picked[i]] : [],
        picked: fight.picked[i],
        next: nextMove(S, i, fight.picked[i]).id,
        yourTurn: !foeSteers || !fight.picked[i],
        msLeft, animLeftMs, pickMs: FIGHT.pickMs,
        ...(this.steering(fight, i) ? { turnMode: true } : {}), ...(fight.auto[i] ? { auto: true } : {}),
        foeWatched, foeSteers, locked, foeReady, bag, ...(fight.squadEnabled?.[i] ? { canSwap: true } : {}),
        trait: traitFor(fight.fighters[i].species, fight.fighters[i].level),
        moves: activeMoves.map((m) => ({
          id: m.id, name: m.name, moveType: m.moveType || mySp, anim: m.anim, priority: m.priority || 0,
          effect: m.effect, power: m.power, description: m.description, ...ready[m.id],
          matchup: dark ? null : matchupTag(m.moveType || mySp, foeSp, m.effect, mySp),
          ...(m.id === jammed ? { jammed: true } : {}),
          ...chance[m.id],
        })),
        ...(surgeChance ? { surge: surgeChance } : {}),
      } : {}),
    };
  }
}
