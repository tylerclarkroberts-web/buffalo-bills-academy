// The shared daily mine (v71): miners on shift at the same time see each other, can ambush someone from behind,
// and challenge each other to a bug fight when they meet face to face (server/fights.js). The server decides everything: positions are
// checked against the maze and a speed limit, "seen" is worked out here from those positions, every roll uses the
// server's random source, and the spoils (acid, play money, tobacco) move only through `raid()` below.
//
// Money here is the Academy's in-app play money (players.json bankroll). It has no cash value and is not connected to
// ConquestK; nothing in this file reads or changes the ConquestK betting switch.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { validCells } from './engine/maze.js';
import { shiftMaze } from './engine/mine-tiers.js';
import { trainingTripOf } from './engine/training-shaft.js';
import { mineDay } from './engine/daily-maze.js';
import { MAX_SHIFT_MS, wildLevelFor } from './mines.js';
import { RUN_SPEED } from './engine/mine-movement.js';
import { sees, touching, behind, onTunnel, lineOfSight } from './engine/pvp-geometry.js';
import { wildAt } from './engine/wild-roam.js';
import { BY_ID, levelFor, xpFor, LEGACY_LEVEL_CAP } from './engine/creatures.js';
import { rarityOf, isRarePlus } from './engine/bug-types.js';
import { isSteeze, STEEZE_JAR_CHANCE, STEEZE_JAR_SIDES } from './engine/steeze.js';
import { isTurkeyLouse, turkeyLouseLive, TURKEY_LOUSE_LEVEL, TURKEY_LOUSE_JAR_CHANCE, TURKEY_LOUSE_JAR_SIDES } from './engine/turkey-louse.js';
import { ITEM } from './catalog/index.js';
import { JAR_IDS, JAR_TIERS, jarChanceFor, missShakes } from './engine/jars.js';
import { healthOf, idOf, isHeesheeHeld, bugLostToHeeshee, HEESHEE_NO_BATTLE, SQUAD_MAX, PARTY_RARE_MAX } from './barn.js';
import { danceId } from './engine/dances.js';
import { cents } from './accounts.js';
import { cleanVariety } from './engine/variety.js';
import { lungeAim, LUNGE } from './engine/chimera.js';
import { placeMoriaDoor } from './engine/moria-door.js';

export const MORIA_DOOR_REACH_TILES = 3.25;

export const PVP = {
  staleMs: 4000,            // a miner who has not reported in this long is not in the tunnels as far as anyone can tell
  awareMs: 4000,            // "has seen you": within the last four seconds
  graceMs: 15000,           // the first 15 s of a shift, nobody can touch you (or touch anyone)
  safeTiles: 2.5,           // the elevator landing is neutral ground
  maxTilesPerSec: (RUN_SPEED / 2.2) * 1.5, // running speed in tiles, with room for network jitter
  slackTiles: 0.6,
  pairCooldownMs: 2 * 3600e3, // the same two miners can only rob each other once every two hours (either way round)
  maxCashLossesPerDay: 3,   // after three cash losses in a mine day you still lose acid (and smokes) but not money
  minShifts: 3,             // greenhorns (fewer finished shifts, or an account under a day old, or a guest) are untouchable
  minAgeMs: 24 * 3600e3,
  cash: { min: 20, max: 100 },
  challengeMs: 30000,       // both miners stay close while picking their teams
  disconnectMs: 15000,      // a battler not heard from for 15 s forfeits
  keepOverMs: 60000,        // a finished battle stays readable for a minute
  maxVisible: 12,
  danceGapMs: 400,          // v89: starting or switching a dance at most every 0.4 s (stopping is always allowed)
  idleShiftMs: 10 * 60e3,   // a shift with no heartbeat or battle call for this long settles automatically
  idleCheckMs: 30e3,        // ...checked at most this often
};

// Wild bugs share the day's tunnels. A miner's own standing bug can fight one. Knock it out and it lies there for a
// few throws of a jar; anything short of a knockout and it keeps the tunnel.
export const WILD = {
  reach: 1.6,   // tiles, by the server's copy of where the miner is: this close and it goes for your bug (the page asks at about one)
  holdMs: 30e3, // it stands its ground while a miner decides: the fight can start from where it was up to this long ago
  throws: 5,    // jars you can throw at a knocked-out bug before it comes to and is gone
  jarBase: 0.6, // flat 60% per throw for ordinary wild bugs, rarities and level gaps once you earn the knockout
  keepAbove: 0, // clamped on arrival: never higher than the bug that beat it
};
/** The chance one throw holds: flat WILD.jarBase (knocking out a tougher or rarer bug is already the hard part). */
export const jarChance = (_rarity = 1, _above = 0) => WILD.jarBase;
/** The level a caught bug arrives at: its own, clamped to at most the bug that beat it (+ WILD.keepAbove). */
export const caughtLevel = (wildLevel, catcherLevel) => Math.max(1, Math.min(wildLevel, catcherLevel + WILD.keepAbove));
// The Lord Howe Island stick insect: a Stage III level-30 raid boss in the tunnels, with 30% jar odds once downed. Own stream (jarInt), never randInt.
export const STICK_ID = 'dryococelus', STICK_JAR_CHANCE = 0.3, STICK_JAR_SIDES = 10000;
export const STICK_BOSS = { evo: 2, mood: 100, gear: 0.06, defense: 0.06, trained: 0.5, lunch: { name: 'Melaleuca Leaf', heal: 15 }, battle: { stance: 'guarded' } };

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const LOANER = { species: 'onymacris', name: 'Gerald', level: 1 }; // the Foreman's lunchbox beetle

export class Pvp {
  constructor({ store, accounts, mines, shop, barn, avatars, now, randInt, jarInt, rageInt, fights }) {
    this.store = store; this.accounts = accounts; this.mines = mines; this.shop = shop; this.barn = barn; this.avatars = avatars;
    this.now = now; this.randInt = randInt || ((n) => crypto.randomInt(n)); this.fights = fights || barn.fights;
    this.jarInt = jarInt || ((n) => crypto.randomInt(n)); // wild-jar rolls, kept off the payout stream
    this.rageInt = rageInt || ((n) => crypto.randomInt(n)); // roid rage rolls (the Bug Gym), off both
    this.doc = store.loadDoc('pvp', { raids: {}, pairs: {}, losses: {} });
    this.doc.raids ||= {}; this.doc.pairs ||= {}; this.doc.losses ||= {};
    this.presence = new Map(); // playerId -> { shiftId, key, x, y, yaw, at, startedAt, seen: Map(otherId -> at), notice, moria }
    this.battles = new Map();  // battleId -> battle (memory only: a restart mid-battle ends it with no spoils)
    this.inBattle = new Map(); // playerId -> battleId
    this.challenges = new Map(); // playerId -> the pending challenge shared by both miners
    this.lungedAt = new Map(); // playerId -> when their Chimera Pickaxe last lunged (memory only: a restart forgives the cooldown)
    this.alive = new Map();    // playerId -> when the server last heard from their page (memory only)
    this.bootAt = this.now();  // after a restart nobody has been heard yet: the idle clock starts here, not at the shift's start
    this.idleCheckedAt = -Infinity;
    this.exempt = () => false; // set by the app: true for a miner whose page is busy elsewhere (the El Halo room holds the heartbeat)
    this.mazes = new Map();
    mines.busy = (id) => this.inBattle.has(id);
    this.recover();
  }
  save() { this.store.saveDoc('pvp', this.doc); }

  // ----- who is where -----
  maze(shift) {
    const cells = validCells(shift.cells) ? shift.cells : 7;
    // A training shaft has its own seed and its own tunnels: a key nobody else's shift can share.
    return this.mazeAt(`${shift.seed}:${cells}:${shift.tier || 0}${trainingTripOf(shift) ? ':' + shift.training : ''}`); // the tier's cave-ins are rock here too
  }
  mazeAt(key) {
    let m = this.mazes.get(key);
    if (!m) {
      const [seed, cells, tier, training] = key.split(':').map(Number);
      m = shiftMaze({ seed, cells, tier, training }); this.mazes.set(key, m);
      if (this.mazes.size > 8) this.mazes.delete(this.mazes.keys().next().value);
    }
    return { key, grid: m.grid, start: m.start };
  }
  shiftOf(playerId) {
    const s = this.mines.doc.active[playerId];
    return s && s.rulesVersion === 2 && !s.settlement ? s : null;
  }
  wildsFor(shift, playerId = null) {
    return shift && this.now() - shift.startedAt < MAX_SHIFT_MS ? this.mines.wildsFor(shift, playerId) : [];
  }
  isStick(wild) { return wild?.species === STICK_ID; }
  legend(playerId, kind, data = {}) { try { this.mines.onLegend?.(playerId, kind, data); } catch { /* admin stats only */ } }
  /** Greenhorns can't be robbed and can't rob: guests, accounts under a day old, fewer than three finished shifts. */
  greenhorn(p) {
    if (!p || p.kind === 'guest' || !(p.google || p.login)) return true;
    if (!p.createdAt || this.now() - p.createdAt < PVP.minAgeMs) return true;
    return (p.mining?.shifts || 0) < PVP.minShifts;
  }
  /** Why this miner is off limits right now (null when fair game). */
  shield(id) {
    const pr = this.presence.get(id), p = this.store.players[id];
    if (!pr) return 'gone';
    if (this.greenhorn(p)) return 'greenhorn';
    if (this.inBattle.has(id)) return 'battle';
    if (this.inMoria(id)) return 'moria'; // through the Doors of Durin: not in the tunnels as far as anyone else is concerned
    if (this.now() - pr.startedAt < PVP.graceMs) return 'elevator';
    const { start } = this.mazeAt(pr.key);
    if (Math.hypot(pr.x - start.x, pr.y - start.y) <= PVP.safeTiles) return 'elevator';
    return null;
  }
  cooling(a, b) { return this.now() - (this.doc.pairs[pairKey(a, b)] || -Infinity) < PVP.pairCooldownMs; }
  aware(a, b) { const t = this.presence.get(a)?.seen.get(b); return t != null && this.now() - t <= PVP.awareMs; }
  /** The page says `moria: true` on every heartbeat while its miner is inside the Mines of Moria (client/src/mines/Mines.jsx). */
  inMoria(id) { return this.presence.get(id)?.moria === true; }
  /** True only when the server verified this miner entered Moria while standing within reach of the Doors of Durin. */
  enteredMoriaDoor(id, shiftId = null) {
    const pr = this.presence.get(id);
    if (!pr || pr.moria !== true || pr.atMoriaDoor !== true) return false;
    if (shiftId && pr.shiftId !== shiftId) return false;
    return this.shiftOf(id)?.id === pr.shiftId;
  }
  fresh(id) { const pr = this.presence.get(id); return pr && this.now() - pr.at <= PVP.staleMs && this.shiftOf(id)?.id === pr.shiftId ? pr : null; }
  /** Everyone else in the same tunnels right now. */
  neighbours(id) {
    const me = this.presence.get(id); if (!me) return [];
    const out = [];
    for (const [oid, pr] of this.presence) if (oid !== id && pr.key === me.key && pr.moria !== true && this.fresh(oid)) out.push([oid, pr]);
    return out;
  }
  /** Could `a` ambush `b` this instant? Geometry from the server's own copy of both positions. */
  canAmbush(a, b) {
    const A = this.fresh(a), B = this.fresh(b);
    if (!A || !B || A.key !== B.key || a === b) return false;
    if (this.shield(a) || this.shield(b) || this.cooling(a, b)) return false;
    const { grid } = this.mazeAt(A.key);
    return touching(A, B) && behind(B, A) && !this.aware(b, a) && lineOfSight(grid, A, B);
  }
  /** A Chimera Pickaxe on this miner's shift (server/engine/chimera.js), or null. */
  chimeraOf(id) { return this.shiftOf(id)?.chimera || null; }
  lungeCooldown(id) { return Math.max(0, (this.lungedAt.get(id) ?? -Infinity) + LUNGE.cooldownMs - this.now()); }
  /**
   * Could `a`'s Chimera Pickaxe lunge at `b` this instant? The same shields, truce and fairness as an ambush, but from
   * further off and from any side: `b` only has to be roughly where `a` is looking, with open tunnel all the way.
   * Returns the landing spot, or null.
   */
  canLunge(a, b) {
    if (!this.chimeraOf(a) || this.lungeCooldown(a) > 0) return null;
    const A = this.fresh(a), B = this.fresh(b);
    if (!A || !B || A.key !== B.key || a === b) return null;
    if (this.inBattle.has(a) || this.inBattle.has(b)) return null;
    if (this.shield(a) || this.shield(b) || this.cooling(a, b)) return null;
    const aim = lungeAim(this.mazeAt(A.key).grid, A, B);
    return aim.ok ? aim : null;
  }
  canBattle(a, b) {
    const A = this.fresh(a), B = this.fresh(b);
    if (!A || !B || A.key !== B.key || a === b) return false;
    if (this.shield(a) || this.shield(b) || this.cooling(a, b)) return false;
    if (this.bugLost(a) || this.bugLost(b) || this.fights.fightOf(a) || this.fights.fightOf(b)) return false;
    return touching(A, B) && this.aware(a, b) && this.aware(b, a) && lineOfSight(this.mazeAt(A.key).grid, A, B);
  }

  /**
   * The browser reports where its miner is about twice a second (four times in a bug battle or a Heeshee chase), and not at all from a hidden tab. Returns who else is down here, whether there is
   * someone to ambush, and the battle this miner is in (if any). A position that is inside rock or further than anyone
   * can run since the last report is refused and the miner is put back (`snap`).
   */
  tick(player, body = {}) {
    if (body.rulesVersion !== 2) { const e = new GameError('The mine has changed. Reload.', 409); e.code = 'mine_reload'; throw e; }
    this.touch(player.id); this.sweep();
    const shiftId = String(body.shiftId || '');
    const shift = this.shiftOf(player.id);
    if (!shift || shift.id !== shiftId) return this.ended(player, shiftId);
    const now = this.now(), { key, grid, start } = this.maze(shift);
    let pr = this.presence.get(player.id);
    if (!pr || pr.shiftId !== shift.id || pr.key !== key) {
      pr = { shiftId: shift.id, key, x: start.x, y: start.y, yaw: 0, at: now, startedAt: shift.startedAt, seen: new Map(), notice: null };
      this.presence.set(player.id, pr);
    }
    const x = Number(body.x), y = Number(body.y), yaw = Number(body.yaw);
    let snap = false, moved = false;
    if (!this.inBattle.has(player.id) && Number.isFinite(x) && Number.isFinite(y)) {
      const p = { x, y };
      // Running room builds with time and is spent by moving, and at most slackTiles of it carries over, so reporting
      // more often never moves a miner faster.
      const credit = Math.min(pr.credit ?? PVP.slackTiles, PVP.slackTiles) + PVP.maxTilesPerSec * Math.max(0, now - pr.at) / 1000;
      const far = Math.hypot(x - pr.x, y - pr.y) > credit;
      // A fresh page (reload, resume) starts the miner back at the elevator: that one jump is allowed, nothing else.
      const restart = body.fresh === true && Math.hypot(x - start.x, y - start.y) <= 1.5;
      if (Math.hypot(x - pr.x, y - pr.y) > 0.02) moved = true;
      if (onTunnel(grid, p) && (!far || restart)) { pr.credit = restart ? PVP.slackTiles : credit - Math.hypot(x - pr.x, y - pr.y); pr.x = x; pr.y = y; } else { pr.credit = credit; snap = true; }
    }
    pr.moria = body.moria === true; // set by every report, so leaving Moria (or a reload, which lands back in the tunnels) shows them again
    if (!pr.moria) {
      pr.atMoriaDoor = false;
    } else if (!pr.atMoriaDoor && String(shift.shaft || '7') === '7' && !trainingTripOf(shift)) {
      const door = placeMoriaDoor(shiftMaze(shift));
      if (door && Math.hypot(pr.x - door.x, pr.y - door.y) <= MORIA_DOOR_REACH_TILES) pr.atMoriaDoor = true;
    }
    if (Number.isFinite(yaw)) pr.yaw = ((yaw % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    this.setDance(pr, body.dance, { now, still: !moved && !snap && !this.inBattle.has(player.id) });
    pr.at = now;
    // Seeing goes both ways each report: my view of them now, and theirs of me from their last pose.
    for (const [oid, o] of this.neighbours(player.id)) {
      if (sees(grid, pr, o)) pr.seen.set(oid, now);
      if (sees(grid, o, pr)) o.seen.set(player.id, now);
    }
    // Acid worms: landings and the drain on the bucket you are carrying. slash/away come from the visor.
    const worms = this.mines.tickWorms(player, {
      pose: { x: pr.x, y: pr.y },
      slash: body.slash,
      hold: body.away === true,
    });
    if (worms.hp === 0) { this.mines.stateFor(player); return this.ended(player, shiftId); } // blacked out: the shift is over and the Foreman has them
    // The Heeshee Mazode, if it has your bug and you are after it (server/mazodeChase.js): did you keep up?
    const mazode = this.mines.chase?.tick?.(player, { x: pr.x, y: pr.y, at: now }) || null;
    const canFight = !this.bugLost(player.id) && !this.fights.fightOf(player.id) && (!!this.bugOf(player.id, false) || (this.barn?.bugs?.(player.id) || []).some((pen) => this.fit(pen)));
    const ambushBug = !this.inBattle.has(player.id) && body.away !== true && canFight
      ? (this.mines.checkCaveAmbush?.(player.id, shiftId, pr.x, pr.y, now) || null)
      : null;
    if (ambushBug && this.barn?.saw?.(player.id, ambushBug.species)) this.barn.save();
    // Drill Arm: the bug keeps drilling the pool the miner started while the miner is elsewhere in the shift.
    const drill = this.mines.autoDrillTick?.(player) || null;
    return { ...this.view(player, { snap, have: body.have }), ...worms, ...(mazode ? { mazode } : {}), ...(ambushBug ? { ambushBug } : {}), ...(drill?.drillDone ? { drillDone: drill.drillDone } : drill ? { drill } : {}) };
  }

  /**
   * v89: a dance is cosmetic. Only the nine known ids pass; walking, a snap or a bug battle ends it; starting or switching
   * is rate limited. It never touches facing, so who can see whom (and so the ambush rules) is exactly as without it.
   */
  setDance(pr, raw, { now, still = true } = {}) {
    const want = still ? danceId(raw) : null;
    if (want === (pr.dance || null)) return;
    if (!want) { pr.dance = null; return; }
    if (now - (pr.danceAt ?? -Infinity) < PVP.danceGapMs) return;
    pr.dance = want; pr.danceAt = now;
  }

  view(player, { snap = false, have = 0 } = {}) {
    const pr = this.presence.get(player.id);
    const others = this.neighbours(player.id).slice(0, PVP.maxVisible).map(([oid, o]) => {
      const p = this.store.players[oid];
      return { id: oid, name: p?.name || 'A miner', avatar: this.avatars?.info(p) || null, x: o.x, y: o.y, yaw: o.yaw,
        bug: this.bugOf(oid, false), shield: this.shield(oid), cooling: this.cooling(player.id, oid), dance: o.dance || null };
    });
    const target = others.find((o) => this.canAmbush(player.id, o.id));
    const invite = this.activeChallenge(player.id);
    const rival = !invite && others.filter((o) => !this.activeChallenge(o.id) && this.canBattle(player.id, o.id))
      .sort((a, b) => Math.hypot(a.x - pr.x, a.y - pr.y) - Math.hypot(b.x - pr.x, b.y - pr.y))[0];
    const party = invite || rival ? this.challengeParty(player.id) : [];
    const incoming = invite?.to === player.id;
    const challenge = invite ? { id: invite.id, incoming, size: invite.bugs.length,
      name: this.store.players[incoming ? invite.from : invite.to]?.name || 'A miner' } : null;
    const challengeTarget = rival ? { id: rival.id, name: rival.name,
      maxSize: Math.min(party.length, this.challengeParty(rival.id).length) } : null;
    const chimera = this.chimeraOf(player.id);
    // the lunge's lock-on: the nearest miner it could reach right now (a plain backstab, when there is one, comes first)
    const lunge = chimera && !target ? others.map((o) => ({ o, aim: this.canLunge(player.id, o.id) })).filter((x) => x.aim).sort((x, y) => x.aim.distance - y.aim.distance)[0] || null : null;
    const notice = pr?.notice || null; if (pr) pr.notice = null;
    const bid = this.inBattle.get(player.id) || pr?.lastBattle;
    const battle = bid && this.battles.has(bid) ? this.battleView(this.battles.get(bid), player.id, have) : null;
    const shift = this.shiftOf(player.id), wilds = this.wildsFor(shift, player.id);
    const canFightWild = !this.bugLost(player.id) && wilds.length > 0 && !this.fights.fightOf(player.id) && (!!this.bugOf(player.id, false) || (this.barn?.bugs?.(player.id) || []).some((pen) => this.fit(pen))); // the partner (an egg due to hatch counts), or any other bug of theirs
    return { serverNow: this.now(), others, wilds, canFightWild, challenge, challengeTarget,
      challengeParty: party.map(pen => (pen ? { id: idOf(pen), name: pen.name, level: levelFor(pen.xp, pen.cap) }
        : { id: 'loaner', name: LOANER.name, level: LOANER.level })), ambush: target ? { id: target.id, name: target.name } : null,
      ...(chimera ? { chimera: { cooldownMs: this.lungeCooldown(player.id) }, lunge: lunge ? { id: lunge.o.id, name: lunge.o.name, x: lunge.o.x, y: lunge.o.y, distance: Math.round(lunge.aim.distance * 100) / 100 } : null } : {}), shield: this.shield(player.id), dance: pr?.dance || null,
      ...(shift?.egg ? { egg: this.mines.eggAvailable(shift, player.id) } : {}),
      ...(shift ? { bugFainted: this.mines.guideDown(player.id), ...this.guideHp(player.id) } : {}), // the guide went down in a fight: the page takes it off the job
      ...(snap ? { snap: { x: pr.x, y: pr.y } } : {}), ...(battle ? { battle } : {}),
      ...(notice ? { notice, shift: this.mines.stateFor(player) } : {}) };
  }

  /** The shift this report is about has ended: say how (an ambush or a lost battle shows its receipt). */
  ended(player, shiftId) {
    const pr = this.presence.get(player.id);
    const bid = pr?.lastBattle || null;
    const battle = bid && this.battles.has(bid) ? this.battleView(this.battles.get(bid), player.id) : null;
    if (pr?.shiftId === shiftId) this.presence.delete(player.id);
    const receipt = this.mines.doc.completed?.[player.id];
    const done = receipt?.shiftId === shiftId ? this.mines.completionView(player, receipt) : { pending: null };
    return { ended: true, ...(battle ? { battle } : {}), ...done };
  }

  // ----- the ambush -----
  ambush(player, body = {}) {
    this.sweep();
    const target = String(body.target || ''), shift = this.shiftOf(player.id);
    if (!shift || shift.id !== String(body.shiftId || '')) throw new GameError('That shift is not yours or already ended.', 409);
    if (target === player.id) throw new GameError('You cannot ambush yourself. You tried. It was sad.', 400);
    if (!this.canAmbush(player.id, target)) throw new GameError('Too late. They are not where you need them to be.', 409);
    const rec = this.raid('ambush', player.id, target);
    const state = this.mines.stateFor(player);
    return { raid: this.publicRaid(rec), ...(state || {}) };
  }

  /**
   * The Chimera Pickaxe's lunge: you cover the gap in a blink and it counts as an ambush (the same raid, the same
   * cash, acid and fossil rules). The server moves you to where you land, so the next heartbeat agrees. A lunge with
   * nobody in reach is refused and still costs nothing; one that connects starts the cooldown.
   */
  lunge(player, body = {}) {
    this.sweep();
    const target = String(body.target || ''), shift = this.shiftOf(player.id);
    if (!shift || shift.id !== String(body.shiftId || '')) throw new GameError('That shift is not yours or already ended.', 409);
    if (!shift.chimera) throw new GameError('Your pick is just a pick.', 409);
    if (target === player.id) throw new GameError('The pick looks at you. You look at the pick. No.', 400);
    const left = this.lungeCooldown(player.id);
    if (left > 0) { const e = new GameError('The pick is still catching its breath.', 429); e.retryMs = left; throw e; }
    const aim = this.canLunge(player.id, target);
    if (!aim) throw new GameError('It lunges at nothing. They are not where you need them to be.', 409);
    const me = this.presence.get(player.id);
    me.x = aim.to.x; me.y = aim.to.y; me.at = this.now();
    this.lungedAt.set(player.id, this.now());
    const rec = this.raid('ambush', player.id, target);
    const state = this.mines.stateFor(player);
    return { raid: { ...this.publicRaid(rec), lunge: true }, landed: { x: aim.to.x, y: aim.to.y }, cooldownMs: LUNGE.cooldownMs, ...(state || {}) };
  }

  // ----- bug battles -----
  /** A pending challenge belongs to both miners and lasts only while they can still fight. */
  activeChallenge(pid) {
    const invite = this.challenges.get(pid);
    if (!invite) return null;
    if (this.now() < invite.until && this.canBattle(invite.from, invite.to)) return invite;
    this.clearChallenge(invite);
    return null;
  }

  clearChallenge(invite) {
    this.challenges.delete(invite.from);
    this.challenges.delete(invite.to);
  }

  challengeShift(player, body) {
    this.touch(player.id);
    this.sweep();
    if (!body.shiftId || this.fresh(player.id)?.shiftId !== body.shiftId) throw new GameError('That shift is not yours or already ended.', 409);
  }

  /** The mine party's standing bugs, or Gerald if nobody came fit to fight. */
  challengeParty(pid) {
    const lead = this.barn.doc.pens[pid];
    if (lead?.stage === 'egg' && this.now() >= lead.hatchAt) this.barn.refresh(pid);
    const party = this.barn.party(pid);
    return party.length ? party : [null];
  }

  challengePicks(pid, ids, size = null) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > SQUAD_MAX || new Set(ids).size !== ids.length
        || !ids.every(id => Number.isSafeInteger(id) || id === 'loaner')) {
      throw new GameError('Pick one to three different bugs from your mine party.', 400);
    }
    if (size !== null && ids.length !== size) throw new GameError('Pick the same number of bugs as the challenger.', 409);
    const party = new Map(this.challengeParty(pid).map(pen => [pen ? idOf(pen) : 'loaner', pen]));
    if (ids.some(id => !party.has(id))) throw new GameError('One of those bugs is no longer in the mine party.', 409);
    const pens = ids.map(id => party.get(id));
    if (pens.filter(pen => pen && isRarePlus(pen.species)).length > PARTY_RARE_MAX) throw new GameError('Only one rare bug per party.', 409);
    return pens;
  }

  challenge(player, body = {}) {
    this.challengeShift(player, body);
    const from = player.id, to = body.target;
    if (typeof to !== 'string' || to === from) throw new GameError('Pick another miner to challenge.', 400);
    const current = this.activeChallenge(from);
    if (current?.from === from && current.to === to && Array.isArray(body.bugs)
        && current.bugs.length === body.bugs.length && current.bugs.every((id, i) => id === body.bugs[i])) return this.view(player);
    if (!this.canBattle(from, to) || current || this.activeChallenge(to)) throw new GameError('That miner is not available for a challenge.', 409);
    this.challengePicks(from, body.bugs);
    if (body.bugs.length > this.challengeParty(to).length) throw new GameError('That miner does not have enough bugs for this fight.', 409);
    const invite = { id: crypto.randomBytes(9).toString('base64url'), from, to, bugs: [...body.bugs], until: this.now() + PVP.challengeMs };
    this.challenges.set(from, invite);
    this.challenges.set(to, invite);
    return this.view(player);
  }

  acceptChallenge(player, body = {}) {
    this.challengeShift(player, body);
    const started = this.battles.get(body.challengeId);
    if (started?.b === player.id && !started.wild && this.inBattle.get(player.id) === started.id) return this.view(player);
    const invite = this.activeChallenge(player.id);
    if (!invite || invite.id !== body.challengeId || invite.to !== player.id) throw new GameError('That challenge is gone.', 409);
    const theirs = this.challengePicks(invite.from, invite.bugs);
    const yours = this.challengePicks(invite.to, body.bugs, theirs.length);
    this.startBattle(invite.id, invite.from, invite.to, [theirs, yours]);
    this.clearChallenge(invite);
    return this.view(player);
  }

  cancelChallenge(player, body = {}) {
    this.challengeShift(player, body);
    const invite = this.activeChallenge(player.id);
    if (invite && invite.id === body.challengeId) this.clearChallenge(invite);
    return this.view(player);
  }

  /** The partner's HP for the mine HUD's heal button. */
  guideHp(playerId) {
    if (this.shiftOf(playerId)?.solo) return {};
    const pen = this.barn?.doc?.pens?.[playerId];
    if (pen?.stage !== 'creature' || !this.barn.hpOf) return {};
    const { health, hp, maxHp } = this.barn.hpOf(pen);
    return { bugHp: { health, hp, maxHp } };
  }
  /** Hatched, alive and standing. */
  fit(pen) { return pen?.stage === 'creature' && !(this.barn.deathAt && this.now() >= this.barn.deathAt(pen)) && !pen.faintedAt && !isHeesheeHeld(pen); }
  /** A solo miner has no team with them. A stolen or held bug also rules out the Foreman's loaner. */
  bugLost(playerId) { return !!this.shiftOf(playerId)?.solo || bugLostToHeeshee(this.barn, playerId, this.mines); }
  /** The bug a miner fights with: the partner, or one of their others by id (`bug`). The Foreman's loaner when that one cannot. */
  bugOf(id, full = true, bug = null) {
    if (!full && this.shiftOf(id)?.solo) return null;
    let pen = bug == null ? this.barn?.doc?.pens?.[id] : this.barn?.penOf?.(id, bug);
    if (pen?.stage === 'egg' && this.now() >= pen.hatchAt) pen = this.barn.refresh(id, bug ?? undefined);
    const alive = pen?.stage === 'creature' && !(this.barn.deathAt && this.now() >= this.barn.deathAt(pen));
    const fit = alive && !pen.faintedAt && !isHeesheeHeld(pen);
    const p = this.store.players[id];
    if (!fit) return full ? { ...LOANER, loaner: true, ownerName: p?.name, ...(alive ? { benched: pen.name } : {}) } : null;
    const view = { species: pen.species, name: pen.name };
    if (!full) {
      if (pen.evo) {
        view.style = { evo: pen.evo };
        if (pen.botched) view.style.botched = pen.botched;
      }
      if (pen.shiny && !isSteeze(pen.species)) view.style = { ...view.style, shiny: true };
      const variety = cleanVariety(pen.variety); if (variety) view.style = { ...view.style, variety }; // its own look (engine/variety.js)
      return view;
    }
    const xp = pen.xp || 0, level = levelFor(xp, pen.cap);
    return { ...view, level, loaner: false, ownerName: p?.name, bornAt: pen.bornAt, xp, cap: pen.cap, health: healthOf(pen) };
  }
  /** Own-side XP bar numbers for the battle screen (null for a loaner). */
  xpBar(xp, cap = LEGACY_LEVEL_CAP) {
    if (xp == null) return null;
    const level = levelFor(xp, cap);
    return { xp, level, from: xpFor(level), to: level >= (cap || LEGACY_LEVEL_CAP) ? null : xpFor(level + 1) };
  }
  startBattle(id, a, b, teams) {
    const now = this.now(), players = [a, b];
    const leads = teams.map((team, i) => {
      const pid = players[i], owner = this.store.players[pid]?.name;
      return team[0] ? this.barn.squadOf(pid, team, owner).lead : { ...LOANER, name: LOANER.name + ' (on loan)', owner };
    });
    const bug = (team) => {
      const pen = team[0];
      return pen ? { bornAt: pen.bornAt, xp: pen.xp || 0, cap: pen.cap } : null;
    };
    const benched = (pid, team) => team[0] ? null : this.bugOf(pid).benched || null;
    const battle = { id, a, b, startedAt: now, lastSeen: { [a]: now, [b]: now }, over: null,
      bugs: { a: bug(teams[0]), b: bug(teams[1]) }, benched: { a: benched(a, teams[0]), b: benched(b, teams[1]) } };
    // A miner who looks away still gets their next bug.
    battle.fight = this.fights.start({ id, kind: 'mine', players, fighters: leads, bugs: leads.map(f => f.bornAt ?? null),
      seed: now + ':' + this.randInt(1e9), watching: players, squadEnabled: teams.map(team => team.length > 1),
      autoSub: true, onFinish: (fight) => this.fought(battle, fight) });
    this.battles.set(id, battle); this.inBattle.set(a, id); this.inBattle.set(b, id);
    for (const pid of players) {
      this.mines.holds.delete(pid);
      const pr = this.presence.get(pid);
      if (pr) { pr.lastBattle = id; pr.dance = null; }
    }
    return battle;
  }
  /**
   * The miner has walked up to one of the day's wild bugs and chosen to fight it: the same ring fight, with nobody in
   * the other corner. `bug` names which of their bugs goes in (the partner if left out); it has to be their own and
   * standing, and the Foreman's loaner the wild bug ignores. `at` is when they met: it waits while they choose.
   */
  meetWild(player, body = {}) {
    this.touch(player.id); this.sweep();
    if (this.shiftOf(player.id)?.solo) throw new GameError('You came down alone.', 409);
    if (this.bugLost(player.id)) throw new GameError(HEESHEE_NO_BATTLE, 409);
    const shift = this.shiftOf(player.id), pr = this.fresh(player.id);
    if (this.inBattle.has(player.id)) return this.view(player);
    const wilds = shift?.id === body.shiftId ? this.wildsFor(shift, player.id) : [];
    const now = this.now(), met = Math.min(now, Math.max(now - WILD.holdMs, Number(body.at) || now));
    const distance = (bug) => { const at = wildAt(bug, met); return pr ? Math.hypot(pr.x - at.x, pr.y - at.y) : Infinity; }; // where it had roamed to when they met
    const ambush = String(body.wildId || '').startsWith('ambush:') ? this.mines.ambushWild?.(shift, String(body.wildId), player.id) : null;
    const wild = ambush || (body.wildId == null ? wilds.toSorted((a, b) => distance(a) - distance(b))[0] : wilds.find(bug => bug.id === body.wildId));
    if (!wild) throw new GameError('There is nothing wild here.', 409);
    const maxReach = wild.ambush ? 2.8 : WILD.reach;
    if (distance(wild) > maxReach) throw new GameError('It is further off than that.', 409);
    for (const battle of this.battles.values()) {
      if (battle.wild?.id === wild.id && (!battle.over || battle.over.jars)) throw new GameError('Another miner is fighting this bug.', 409);
    }
    if (body.bug != null && this.bugOf(player.id, true, body.bug).loaner) throw new GameError('That one is in no state to fight.', 409);
    if (isTurkeyLouse(wild.species) && !wild.force && !turkeyLouseLive(now)) throw new GameError('Thanksgiving is over. The Turkey Louse is gone.', 409);
    if (!this.startWild(player.id, shift, wild, body.bug ?? null)) throw new GameError('It looks straight past you. It wants a bug to fight.', 409);
    return this.view(player);
  }
  /** The miner has caught sight of one of the day's wild bugs: it goes in their Bugdex. ponytail: takes the page's word that it was in view; nothing is paid for a sighting. */
  sawWild(player, body = {}) {
    const shift = this.shiftOf(player.id), wild = shift?.id === body.shiftId && this.wildsFor(shift, player.id).find((bug) => bug.id === body.wildId);
    if (wild && this.barn.saw(player.id, wild.species)) this.barn.save();
    return { seen: !!wild };
  }
  startWild(a, shift, wild, bug = null) {
    if (this.bugLost(a)) return null;
    const mine = this.bugOf(a, true, bug);
    if (mine.loaner || this.fights.fightOf(a)) return null;
    const now = this.now(), id = crypto.randomBytes(9).toString('base64url'), { species } = wild;
    // Guard against bringing a low-level party to spawn a weak Rare and swapping/picking a stronger non-party stall bug.
    const refLevel = Math.max(this.barn?.mineLevel?.(a) || 1, mine.level || 1);
    const level = wild.stray ? wild.level : (wildLevelFor({ id: wild.id, species, refLevel }) ?? wild.level);
    if (isTurkeyLouse(species) && !wild.force && !turkeyLouseLive(now)) return null;
    // a stray (a released bug) fights under its own name and says whose it was
    const battle = { id, a, b: null, wild: { id: wild.id, species, level, name: wild.stray?.name || BY_ID[species].name, ...(wild.shiny ? { shiny: true } : {}), ...(wild.ambush ? { ambush: true } : {}), ...(wild.stray ? { stray: wild.stray } : {}), ...(wild.force ? { force: true } : {}) }, shiftId: shift.id, startedAt: now, lastSeen: { [a]: now }, over: null,
      bugs: { a: { bornAt: mine.bornAt, xp: mine.xp, cap: mine.cap }, b: null }, benched: { a: null, b: null },
      rage: this.barn.gymOf?.(this.barn.penOf(a, bug))?.rage || 0 }; // the Bug Gym: its roid rage chance, as it walked in
    const myLead = this.barn.penOf(a, bug), leadFighter = this.barn.partyFighters(a, myLead, { owner: mine.ownerName }).lead; // the saved mine party behind whichever of them leads
    battle.fight = this.fights.start({ id, kind: 'mine', players: [a, null], bugs: [mine.bornAt, null], seed: `${now}:${this.randInt(1e9)}`, watching: [a],
      squadEnabled: [true, false], fighters: [leadFighter, { species, name: battle.wild.name, level, wild: true, ...(this.isStick(wild) ? STICK_BOSS : {}), ...(wild.shiny ? { style: { shiny: true } } : {}), ...(wild.stray ? { owner: `abandoned by ${wild.stray.owner}` } : {}) }],
      onFinish: (fight) => this.fought(battle, fight) });
    this.battles.set(id, battle); this.inBattle.set(a, id);
    this.mines.holds.delete(a); const pr = this.presence.get(a); if (pr) pr.lastBattle = id;
    if (this.isStick(wild)) this.legend(a, 'battle', { wildId: wild.id, force: !!wild.force });
    return battle;
  }
  /**
   * A wild bug knocked out by the miner's bug lies there for WILD.throws jars (`over.jars`); any other ending and it
   * leaves the shift. A verdict pays battle XP either way.
   */
  wildOver(battle, winnerSide, reason, fight) {
    const ko = winnerSide === 'a' && reason === 'fainted' && !battle.wild.force;
    if (ko && this.roidRage(battle)) { // juiced: it finishes the job before anyone can reach for a jar
      battle.over.rage = { killed: battle.wild.name, chance: battle.rage };
      this.mines.wildGone(battle.a, battle.shiftId, battle.wild.id);
      console.log(`[gym] roid rage: ${battle.a}'s ${fight.fighters[0]?.name} killed the knocked-out ${battle.wild.name} (${battle.wild.id}) at ${Math.round(battle.rage * 100)}%`);
    } else if (ko) battle.over.jars = WILD.throws;
    else this.mines.wildGone(battle.a, battle.shiftId, battle.wild.id);
    if (this.isStick(battle.wild) && !battle.wild.force) this.legend(battle.a, winnerSide === 'a' ? 'win' : 'loss', { reason });
    if (reason === 'fainted' || reason === 'decision') {
      battle.over.bug = this.barn.battleResult(battle.a, { battleId: battle.id, bornAt: battle.bugs.a.bornAt,
        won: winnerSide === 'a', fainted: fight.S.hp[0] === 0, foeLevel: battle.wild.level, foeName: battle.wild.stray ? `${battle.wild.stray.owner}'s abandoned ${battle.wild.name}` : `a wild ${battle.wild.name}`, odds: fight.line });
    }
  }
  /** What a throw at this knocked-out bug is worth: the chance it holds and the level it would arrive at. */
  /** The Bug Gym's roid rage: rolled once, at the knockout, against the chance the bug walked in with. Never for a clean bug. */
  roidRage(battle) {
    const chance = Math.max(0, Math.min(1, Number(battle.rage) || 0));
    return chance > 0 && this.rageInt(10000) < Math.round(chance * 10000);
  }
  jarOdds(battle, jarId = 'jar', shaft = '7') {
    const entered = battle.fight.S?.party?.[0]?.filter((p) => p.entered) || [];
    const mine = entered.length ? Math.max(...entered.map((p) => p.state?.lvl || battle.fight.fighters[0].level)) : battle.fight.fighters[0].level;
    const keeps = isTurkeyLouse(battle.wild.species) ? TURKEY_LOUSE_LEVEL : caughtLevel(battle.wild.level, mine);
    const base = this.isStick(battle.wild) ? STICK_JAR_CHANCE
      : isSteeze(battle.wild.species) ? STEEZE_JAR_CHANCE
      : isTurkeyLouse(battle.wild.species) ? TURKEY_LOUSE_JAR_CHANCE
      : jarChance(rarityOf(battle.wild.species), battle.wild.level - mine);
    if (jarId === 'jar') return { chance: base, keeps };
    const tier = jarChanceFor(jarId, { species: battle.wild.species, baseChance: base, shaft });
    return { chance: tier.chance, keeps, boosted: tier.boosted, master: tier.master };
  }
  jarOptions(battle, pid) {
    const shaft = this.shiftOf(pid)?.shaft || '7';
    const own = this.shop?.jarsByKind?.(pid) || { jar: this.shop?.jars?.(pid) || 0 };
    return JAR_IDS.map((id) => {
      const t = JAR_TIERS[id], o = this.jarOdds(battle, id, shaft);
      return { id, name: t.name, short: t.short, price: t.price, emoji: t.emoji, pix: t.pix, award: !!t.award, have: own[id] || 0, chance: o.chance, boosted: !!o.boosted, master: !!o.master };
    });
  }
  /**
   * Throw a jar at the wild bug your bug has just knocked out. You need a jar (General Store) and a free stall, and you
   * get WILD.throws tries before it comes to and is gone. A miss still spends the jar.
   */
  jar(player, body = {}) {
    const peek = this.battles.get(String(body.battleId || ''));
    if (isTurkeyLouse(peek?.wild?.species) && !turkeyLouseLive(this.now())) throw new GameError('Thanksgiving is over. The Turkey Louse slipped away.', 409);
    this.touch(player.id); this.sweep();
    const battle = this.battles.get(String(body.battleId || ''));
    if (isTurkeyLouse(battle?.wild?.species) && !turkeyLouseLive(this.now())) throw new GameError('Thanksgiving is over. The Turkey Louse slipped away.', 409);
    if (battle?.wild?.force) throw new GameError('This one is only here for you to see. It cannot be jarred.', 409);
    if (battle?.wild && battle.a === player.id && battle.over?.rage) throw new GameError(`There is nothing left to jar. Your bug saw red and crushed the ${battle.wild.name}.`, 409);
    if (!battle?.wild || battle.a !== player.id || !battle.over?.jars) throw new GameError(battle?.wild && battle.a === player.id && !battle.over ? 'Knock it out first. It is far too lively for a jar.' : 'It is gone.', 409);
    const existing = this.barn.replaceCandidate?.(player.id, battle.wild.species, null, { farmCapOnly: true }) || null;
    if (existing?.blocked) throw new GameError(existing.blocked, 409);
    if (body.jar != null && !JAR_TIERS[String(body.jar)]) throw new GameError('No such jar.', 400);
    const chosenJar = body.jar != null ? String(body.jar) : (this.shop.pickDefaultJar?.(player.id) || 'jar');
    if (!this.shop.jars(player.id, chosenJar)) throw new GameError('You are out of jars. The General Store sells them.', 409);
    const shaft = this.shiftOf(player.id)?.shaft || '7';
    const { chance, keeps, master } = this.jarOdds(battle, chosenJar, shaft);
    const held = master ? true
      : this.isStick(battle.wild)
        ? this.jarInt(STICK_JAR_SIDES) < Math.round(chance * STICK_JAR_SIDES)
        : isSteeze(battle.wild.species)
          ? this.jarInt(STEEZE_JAR_SIDES) < Math.round(chance * STEEZE_JAR_SIDES)
          : isTurkeyLouse(battle.wild.species)
            ? this.jarInt(TURKEY_LOUSE_JAR_SIDES) < Math.round(chance * TURKEY_LOUSE_JAR_SIDES)
            : this.randInt(1000) < Math.round(chance * 1000);
    const wildId = battle.wild.id, battleId = battle.id;
    if (!this.shop.takeJar(player.id, held ? { wildId, battleId } : null, chosenJar)) throw new GameError('You are out of jars. The General Store sells them.', 409);
    if (held) {
      const caught = this.barn.adopt(player.id, { wildId, battleId, species: battle.wild.species, level: keeps, name: battle.wild.stray?.name, shiny: !!battle.wild.shiny, routeDuplicates: true });
      const bumped = this.barn.lastPlacement?.bumped;
      const replaced = this.barn.lastPlacement?.replaced;
      const duplicate = !!this.barn.lastPlacement?.duplicate;
      const caughtId = caught.eggAt || caught.bornAt;
      Object.assign(battle.over, { jars: 0, reason: 'jarred', caught: caught.name, caughtId, caughtJar: chosenJar, shiny: !!caught.shiny,
        ...(this.barn.whereIs(player.id, caught) === 'farm' ? { farm: true } : {}),
        ...(duplicate ? { duplicate: true } : {}),
        ...(bumped ? { bumped: bumped.name } : {}),
        ...(replaced ? { replaced: replaced.name } : {}) });
      if (this.isStick(battle.wild)) this.legend(player.id, 'catch', { wildId, battleId });
      return { held: true, shakes: chosenJar === 'jar-velvet' ? 1 : 3, jar: chosenJar, battle: this.battleView(battle, player.id, body.have) };
    }
    if (--battle.over.jars <= 0) this.wildAwake(battle);
    else if (this.isStick(battle.wild)) this.legend(player.id, 'miss', { wildId, battleId, left: battle.over.jars });
    const shakes = missShakes(chance, ((battle.over.jars + 1) * 0.29 + battle.wild.level * 0.13) % 1);
    const freeSwing = this.mines.jarSmack?.(player.id, battle.shiftId, battle.wild.name, battle.over.jars <= 0) || null;
    return { held: false, shakes, jar: chosenJar, ...(freeSwing ? { freeSwing } : {}), battle: this.battleView(battle, player.id, body.have) };
  }
  /** Out of throws, or nobody came back to it: it comes to and leaves the shift. */
  wildAwake(battle) {
    const already = battle.over.awake;
    battle.over.jars = 0; battle.over.awake = true;
    this.mines.wildGone(battle.a, battle.shiftId, battle.wild.id);
    if (!already && this.isStick(battle.wild) && !battle.over.caught) this.legend(battle.a, 'escape', { wildId: battle.wild.id, timeout: true });
  }
  /** The fight ran its course. A draw at the bell is no contest: nobody is robbed. */
  fought(battle, fight) {
    if (battle.over) return; // a forfeit or a disconnect already ended it
    const winner = fight.over.winner;
    const reason = winner === null ? 'draw' : fight.S.hp[1 - winner] === 0 ? 'fainted' : 'decision';
    this.finish(battle, winner === 1 ? 'b' : 'a', reason);
  }
  /** Hearing from a battler at all keeps them in the fight (before the sweep decides who has gone quiet). */
  touch(pid) { this.alive.set(pid, this.now()); const b = this.battles.get(this.inBattle.get(pid)); if (b && !b.over) b.lastSeen[pid] = this.now(); }
  sideOf(battle, pid) { return battle.a === pid ? 'a' : battle.b === pid ? 'b' : null; }
  /** The ring's view of the fight from this miner's corner, plus what the mine adds: the spoils and the bug's XP. */
  battleView(battle, pid, have = 0) {
    const side = this.sideOf(battle, pid);
    if (!side) return null;
    battle.lastSeen[pid] = this.now();
    const rec = battle.over?.raid ? this.doc.raids[battle.over.raid] : null;
    const mine = battle.wild ? battle.over?.bug || null : rec?.barn?.[side === battle.over?.winner ? 'winner' : 'loser'] || null;
    const xpBefore = battle.bugs?.[side]?.xp;
    let wildJar = null;
    if (battle.wild && battle.over?.jars) {
      const rep = this.barn.replaceCandidate?.(pid, battle.wild.species, null, { farmCapOnly: true }) || null;
      const activeDup = !rep && !!this.barn.activeSpeciesPen?.(pid, battle.wild.species);
      const farm = this.barn.catchGoesToFarm(pid, battle.wild.species, { routeDuplicates: true });
      const bumped = !farm && !this.barn.room(pid) ? this.barn.steezeTarget(pid)?.pen?.name : null;
      wildJar = {
        have: this.shop.jars(pid),
        room: true,
        farm,
        ...(activeDup && this.barn.room(pid) ? { duplicate: true } : {}),
        ...(bumped ? { bumped } : {}),
        ...(rep && !rep.blocked ? { replaces: { name: rep.name, level: rep.level, ...(rep.evo ? { evo: rep.evo } : {}), ...(rep.farm ? { farm: true } : {}) } } : {}),
        ...(rep?.blocked ? { replaceBlocked: rep.blocked } : {}),
        left: battle.over.jars,
        ...this.jarOdds(battle),
      };
    }
    return { ...this.fights.view(battle.fight, pid, have, { turnMode: true }), benched: battle.benched?.[side] || null,
      // against a wild bug: how many jars you carry, whether a stall is free, and the chance one holds right now (0 until it is weak enough)
      // against a wild bug; once it is knocked out: how many jars you carry, whether a stall is free, the throws left, the chance one holds and the level it would arrive at,
      // and `yours`: the one of this species already in their barn (null when it would be new)
      ...(battle.wild ? { wild: true, wildId: battle.wild.id, rarity: rarityOf(battle.wild.species), jarsHave: this.shop.jars(pid), ...(wildJar ? { jar: wildJar, jarOptions: this.jarOptions(battle, pid), yours: this.barn.keeps(pid, battle.wild.species) } : {}) } : {}),
      over: battle.over ? { won: battle.over.winner === side, reason: battle.over.reason, ...(battle.over.caught ? { caught: battle.over.caught } : {}), ...(battle.over.caughtId ? { caughtId: battle.over.caughtId } : {}), ...(battle.over.caughtJar ? { caughtJar: battle.over.caughtJar } : {}), ...(battle.over.shiny ? { shiny: true } : {}), ...(battle.over.farm ? { farm: true } : {}), ...(battle.over.duplicate ? { duplicate: true } : {}), ...(battle.over.bumped ? { bumped: battle.over.bumped } : {}), ...(battle.over.replaced ? { replaced: battle.over.replaced } : {}), ...(battle.over.awake ? { awake: true } : {}), ...(battle.over.rage ? { rage: battle.over.rage } : {}), raid: rec ? this.publicRaid(rec, pid) : null,
        // what happened to your own bug: XP (with the win bonus), level change, and whether it fainted
        bug: mine && !mine.skipped ? { xp: mine.xp || 0, bonus: mine.bonus || 0, fainted: !!mine.fainted, levelBefore: mine.levelBefore, levelAfter: mine.levelAfter, xpBar: this.xpBar((xpBefore || 0) + (mine.xp || 0), battle.bugs?.[side]?.cap) } : null,
        foeFainted: battle.over.winner === side && !!rec?.barn?.loser?.fainted, killPrompt: this.barn?.killPromptFor?.(battle.id, pid) || null } : null };
  }
  /** Line up your bug's next moves (up to three). */
  move(player, body = {}) {
    this.touch(player.id); this.sweep();
    const id = this.inBattle.get(player.id), battle = id && this.battles.get(id);
    if (!battle || battle.id !== String(body.battleId || '')) throw new GameError('That battle is over.', 409);
    if (!this.fights.line(battle.fight, player.id, body.moves, { act: !!body.act, swap: body.swap })) throw new GameError('Your bug does not know that one.', 400);
    return { battle: this.battleView(battle, player.id, body.have) };
  }
  /** Walking away from a battle (clocking out, closing the page for good) is a forfeit. */
  forfeit(playerId, reason = 'forfeit') {
    const id = this.inBattle.get(playerId), battle = id && this.battles.get(id);
    if (!battle || battle.over) return null;
    const side = this.sideOf(battle, playerId);
    this.finish(battle, side === 'a' ? 'b' : 'a', reason);
    return battle;
  }
  finish(battle, winnerSide, reason, caught) {
    const winner = winnerSide === 'a' ? battle.a : battle.b, loser = winnerSide === 'a' ? battle.b : battle.a;
    this.inBattle.delete(battle.a); this.inBattle.delete(battle.b);
    battle.over = { winner: winnerSide, reason, at: this.now(), raid: null, ...(caught ? { caught } : {}) };
    const fight = battle.fight, w = winnerSide === 'a' ? 0 : 1;
    this.fights.finish(fight, reason === 'draw' ? null : w, reason); // stops a fight that was walked out on; a no-op when it ran its course
    for (const [k, i] of [['a', 0], ['b', 1]]) if (battle.bugs?.[k]) {
      const party = fight.S.party?.[i] || [];
      for (const entry of party) if (entry.entered && entry.state?.ate && entry.bornAt != null) this.barn?.lunchEaten?.(battle[k], entry.bornAt);
      if (!party.length && fight.S.side[i].ate) this.barn?.lunchEaten?.(battle[k], battle.bugs[k].bornAt);
    }
    if (battle.wild) { this.wildOver(battle, winnerSide, reason, fight); this.logBattle(battle, w, reason); return; }
    if (reason === 'abandoned') return; // nobody left to collect, and nobody to tell
    if (reason === 'draw') { this.logBattle(battle, null, reason); return; }
    const loserSide = winnerSide === 'a' ? 'b' : 'a';
    const bugs = { winner: battle.bugs?.[winnerSide] ? { ...battle.bugs[winnerSide], odds: this.fights.lineOf(fight, w) } : null,
      loser: battle.bugs?.[loserSide] ? { ...battle.bugs[loserSide], fainted: fight.S.hp[1 - w] === 0 } : null, fought: reason === 'fainted' || reason === 'decision',
      winnerBug: fight.fighters[w].name, loserBug: fight.fighters[1 - w].name };
    battle.over.raid = this.raid('battle', winner, loser, battle.id, bugs).id;
    if (reason === 'fainted' || reason === 'decision') {
      const victimBornAt = fight.bugs?.[1 - w] ?? battle.bugs?.[loserSide]?.bornAt ?? null;
      this.barn?.offerKillPrompt?.({ fightId: battle.id, kind: 'mine', killerId: winner, victimId: loser, killerFighter: fight.fighters[w], victimBornAt });
    }
    this.logBattle(battle, w, reason);
  }
  /** The leaderboard's battle record (server/battles.js): both corners as they fought, the result, the XP and cash. */
  logBattle(battle, winner, reason) {
    const log = this.barn?.battleLog;
    if (!log) return;
    const fight = battle.fight, bug = (f) => (f ? { name: f.name, species: f.species, level: f.level } : null);
    const walked = ['forfeit', 'disconnect'].includes(reason) ? reason : null;
    if (battle.wild) {
      const w = battle.wild, foe = w.stray ? `${w.stray.owner}'s abandoned ${w.name}` : `a wild ${w.name}`;
      log.record({ id: battle.id, type: 'wild', at: battle.over.at, winner, reason: walked || (battle.over.rage ? 'roid rage' : null),
        sides: [{ pid: battle.a, name: this.store.players[battle.a]?.name || 'A miner', bug: bug(fight.fighters[0]), xp: battle.over.bug?.xp ?? 0 },
          { pid: null, name: foe, bug: bug(fight.fighters[1]) }] });
      return;
    }
    const rec = battle.over.raid ? this.doc.raids[battle.over.raid] : null, cash = rec ? (rec.paid ?? rec.cash ?? 0) : 0;
    const take = (i) => (winner === null ? {} : { cash: winner === i ? cash : -cash, ...(rec?.barn?.[winner === i ? 'winner' : 'loser'] ? { xp: rec.barn[winner === i ? 'winner' : 'loser'].xp || 0 } : {}) });
    log.record({ id: battle.id, type: 'raid', at: battle.over.at, winner, reason: walked,
      sides: [battle.a, battle.b].map((pid, i) => ({ pid, name: this.store.players[pid]?.name || 'A miner', bug: bug(fight.fighters[i]), ...take(i) })) });
  }
  /** Turn timers and disconnects, checked on every PvP request (and by the app's one-second sweep). */
  sweep() {
    const now = this.now();
    for (const battle of this.battles.values()) {
      if (!battle.wild || battle.over) continue;
      const shift = this.shiftOf(battle.a);
      const present = battle.wild.ambush ? !!this.mines.ambushWild?.(shift, battle.wild.id, battle.a) : this.wildsFor(shift, battle.a).some(bug => bug.id === battle.wild.id);
      if (shift?.id !== battle.shiftId || !present) this.finish(battle, 'b', 'forfeit');
      else if (now - battle.lastSeen[battle.a] > PVP.disconnectMs) this.finish(battle, 'b', 'disconnect');
    }
    this.fights.sweep();
    for (const [id, battle] of this.battles) {
      if (battle.over) { if (now - battle.over.at > PVP.keepOverMs) { if (battle.over.jars) this.wildAwake(battle); this.battles.delete(id); } continue; }
      const goneA = now - battle.lastSeen[battle.a] > PVP.disconnectMs, goneB = now - battle.lastSeen[battle.b] > PVP.disconnectMs;
      if (goneA && goneB) { this.finish(battle, 'a', 'abandoned'); continue; } // nobody left to collect: no spoils
      if (goneA || goneB) this.finish(battle, goneA ? 'b' : 'a', 'disconnect');
    }
    this.endIdle(now);
    for (const pid of this.challenges.keys()) this.activeChallenge(pid);
    // Forget miners whose shift is over (a battle loser keeps theirs until their page hears how it went).
    for (const [pid, pr] of this.presence) if (this.shiftOf(pid)?.id !== pr.shiftId && !(pr.lastBattle && this.battles.has(pr.lastBattle)) && !this.inBattle.has(pid)) this.presence.delete(pid);
    for (const pid of this.alive.keys()) if (!this.shiftOf(pid)) this.alive.delete(pid);
  }

  /**
   * Clock out shifts nobody is at any more (a closed laptop, a phone in a pocket: the page stops its heartbeat when it is hidden).
   * It is the Foreman's own `Mines.settle`, exactly what POST /mines/quit and the 30-minute time-out run: the bucket pays as it
   * would have when they came back, a blackout or an empty bucket pays nothing, and the receipt waits for their next visit.
   * Nothing here pays, refunds or moves money by itself. Not while they are in a bug battle (that has its own 15 s disconnect).
   */
  endIdle(now = this.now()) {
    if (now - this.idleCheckedAt < PVP.idleCheckMs) return;
    this.idleCheckedAt = now;
    for (const [pid, shift] of Object.entries(this.mines.doc.active || {})) {
      if (!shift || shift.rulesVersion !== 2 || shift.settlement || this.inBattle.has(pid)) continue;
      if (now - Math.max(shift.startedAt || 0, this.bootAt, this.alive.get(pid) || 0) < PVP.idleShiftMs) continue;
      try {
        if (this.exempt(pid)) continue;
        const player = this.store.players[pid]; if (!player) continue;
        this.mines.settle(this.accounts.ensure(player), shift);
      } catch (e) { console.error('[pvp] idle clock-out', pid, e); }
    }
  }

  // ----- the spoils -----
  /**
   * Prepare the whole raid, persist it, then apply it in three idempotent steps: the mines (end the loser's shift,
   * pour their bucket into the winner's), the bankrolls (one atomic players.json write for both), and, after a bug
   * battle, the tobacco (one shop.json write). Each step leaves a marker keyed by the raid id, and `recover()` finishes
   * any raid a crash interrupted, so nothing can be paid twice or half-moved for good.
   */
  raid(kind, winnerId, loserId, battleId = null, bugs = null) {
    const now = this.now(), day = mineDay(now);
    const winner = this.accounts.ensure(this.store.players[winnerId]), loser = this.accounts.ensure(this.store.players[loserId]);
    if (!winner || !loser || winnerId === loserId) throw new GameError('Nobody to rob.', 409);
    const losses = this.doc.losses[loserId]?.day === day ? this.doc.losses[loserId].n : 0;
    let cash = 0;
    if (losses < PVP.maxCashLossesPerDay) {
      const roll = PVP.cash.min + this.randInt(PVP.cash.max - PVP.cash.min + 1);
      cash = Math.max(0, Math.min(roll, Math.floor(Math.max(0, loser.bankroll) * 100) / 100));
    }
    const tobacco = kind === 'battle' ? this.shop?.tobaccoOf(loserId) || [] : [];
    const rec = { id: crypto.randomBytes(9).toString('base64url'), kind, at: now, day, battleId,
      winner: winnerId, winnerName: winner.name, loser: loserId, loserName: loser.name,
      winnerShift: this.shiftOf(winnerId)?.id || null, loserShift: this.shiftOf(loserId)?.id || null,
      cash: cents(cash), cashCapped: losses >= PVP.maxCashLossesPerDay, tobacco, tobaccoNames: tobacco.map((id) => ITEM[id]?.name || id), ...(bugs ? { bugs } : {}), steps: {} };
    this.doc = { ...this.doc, raids: { ...this.doc.raids, [rec.id]: rec }, pairs: { ...this.doc.pairs, [pairKey(winnerId, loserId)]: now },
      losses: { ...this.doc.losses, ...(cash > 0 ? { [loserId]: { day, n: losses + 1 } } : {}) } };
    this.save();
    return this.apply(rec);
  }
  apply(rec) {
    if (!rec.steps.mines) { rec.mines = this.mines.applyRaid(rec); rec.steps.mines = true; this.save(); }
    if (!rec.steps.money) { rec.paid = this.pay(rec); rec.steps.money = true; this.save(); }
    if (!rec.steps.shop) { rec.shop = rec.tobacco.length && this.shop ? this.shop.applyRaid(rec) : { moved: [], smoked: [] }; rec.steps.shop = true; this.save(); }
    if (rec.bugs && !rec.steps.barn) { rec.barn = this.settleBugs(rec); rec.steps.barn = true; this.save(); }
    if (!rec.done) {
      rec.done = true; this.prune(); this.save();
      const pr = this.presence.get(rec.winner); if (pr) pr.notice = this.publicRaid(rec, rec.winner);
      if (this.presence.get(rec.loser)) this.presence.get(rec.loser).seen.clear();
    }
    return rec;
  }
  /** Older raids always fainted the losing bug and did not store a separate knockout flag. */
  settleBugs(rec) {
    const b = rec.bugs, out = { winner: null, loser: null };
    if (!this.barn?.battleResult) return out;
    if (b.winner) out.winner = this.barn.battleResult(rec.winner, { battleId: rec.battleId, bornAt: b.winner.bornAt, won: true, foeName: rec.loserName, odds: b.winner.odds, foeLevel: b.loser ? levelFor(b.loser.xp || 0, b.loser.cap) : 1 });
    if (b.loser) out.loser = this.barn.battleResult(rec.loser, { battleId: rec.battleId, bornAt: b.loser.bornAt, won: false, fought: b.fought, fainted: b.loser.fainted ?? true, foeName: rec.winnerName, foeLevel: b.winner ? levelFor(b.winner.xp || 0, b.winner.cap) : 1 });
    return out;
  }
  /** Both bankrolls in one atomic write, with the raid id on both players so a retry is a no-op. Never below zero. */
  pay(rec) {
    const winner = this.store.players[rec.winner], loser = this.store.players[rec.loser];
    if (!winner || !loser) return 0;
    if ((loser.pvp?.raids || []).includes(rec.id)) return rec.cash;
    const amount = cents(Math.max(0, Math.min(rec.cash, loser.bankroll)));
    const mark = (p) => ({ ...(p.pvp || {}), raids: [...(p.pvp?.raids || []), rec.id].slice(-50) });
    const l = { ...loser, pvp: mark(loser) }, w = { ...winner, pvp: mark(winner) };
    const battle = rec.kind === 'battle';
    if (amount > 0) {
      this.accounts.change(l, -amount, 'pvp', `Acid Mines: ${battle ? 'lost a bug battle to' : 'ambushed by'} ${rec.winnerName}`, { save: false });
      this.accounts.change(w, amount, 'pvp', `Acid Mines: ${battle ? 'won a bug battle against' : 'ambushed'} ${rec.loserName}`, { save: false });
    }
    this.store.commitPlayerDrafts([l, w]);
    return amount;
  }
  prune() {
    const cut = this.now() - 30 * 86400e3, raids = { ...this.doc.raids }, pairs = { ...this.doc.pairs };
    for (const [id, r] of Object.entries(raids)) if (r.done && r.at < cut) delete raids[id];
    for (const [k, t] of Object.entries(pairs)) if (this.now() - t > PVP.pairCooldownMs) delete pairs[k];
    this.doc = { ...this.doc, raids, pairs };
  }
  recover() {
    for (const rec of Object.values(this.doc.raids)) if (!rec.done) { try { this.apply(rec); } catch (e) { console.error(`[pvp] raid ${rec.id} recovery failed: ${e.message}`); } }
  }
  publicRaid(rec, viewer) {
    if (!rec) return null;
    const won = viewer ? rec.winner === viewer : true;
    return { id: rec.id, kind: rec.kind, won, winner: rec.winnerName, loser: rec.loserName, cash: rec.paid ?? rec.cash, cashCapped: !!rec.cashCapped,
      acid: rec.mines?.acid ?? 0, gained: rec.mines?.gained ?? 0, spilled: rec.mines?.spilled ?? 0,
      ...(rec.mines?.fossilStolen ? { fossilStolen: rec.mines.fossilStolen } : {}),
      ...(rec.mines?.fossilLost ? { fossilLost: rec.mines.fossilLost } : {}),
      tobacco: (rec.shop?.moved || []).map((id) => ITEM[id]?.name || id), smoked: (rec.shop?.smoked || []).map((id) => ITEM[id]?.name || id),
      ...(rec.bugs ? { winnerBug: rec.bugs.winnerBug || null, loserBug: rec.bugs.loserBug || null, fainted: !!rec.barn?.loser?.fainted, bugXp: (won ? rec.barn?.winner?.xp : rec.barn?.loser?.xp) || 0 } : {}) };
  }
  forget(playerId) {
    this.forfeit(playerId, 'forfeit');
    const invite = this.challenges.get(playerId);
    if (invite) this.clearChallenge(invite);
    this.presence.delete(playerId);
  }
}
