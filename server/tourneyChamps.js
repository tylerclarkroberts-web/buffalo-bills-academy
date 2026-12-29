// Tourney champions: the grand prize for winning a tourney table. Cosmetic only. No money is made or moved here.
//
// What "winning a table" means: the tourney tables never end, so a win is the table's own clean sweep (server/engine/sweep.js):
// when a hand finishes, one player holds every chip and at least one other seated player is out of chips. Leaving with chips
// is not a win and neither is a fold that leaves everyone still holding some. Each sweep has a unique id, so a win is counted
// once however many times the table is saved or reloaded.
//
// The prize is a Champion's Cup in the room's own look (a tin cup in the Dungeon up to a gold one in Big Bill's Back Room),
// kept per player per level, plus the Grand Slam for holding a cup from every level. It lives in its own file
// (tourney-champs.json), not in players.json or any ledger.
import { TOURNEY_LEVELS, tourneyLevel } from './tourney.js';

const KEEP_WINS = 300;       // newest wins kept for the Hall of Champions
const FRESH_MS = 24 * 3600e3; // the winner's "you took the table" card is offered for a day
export const HEADSUP_CUP_COOLDOWN_MS = 6 * 3600e3; // prevent two accounts farming cups in 1v1 sweeps

export class TourneyChamps {
  constructor({ store, now, service = null }) {
    this.store = store; this.now = now; this.service = service;
    this.doc = store.loadDoc('tourney-champs', { wins: [], tally: {}, last: {}, pairLast: {} });
    this.doc.wins ||= []; this.doc.tally ||= {}; this.doc.last ||= {}; this.doc.pairLast ||= {};
  }
  save() { this.store.saveDoc('tourney-champs', this.doc); }

  /** Called when a tourney table records a sweep. Idempotent: the same sweep id never pays out twice. */
  record(t) {
    const sw = t?.sweep;
    const level = t?.tourney ? tourneyLevel(t.tourney) : null;
    if (!level || !sw?.winner?.playerId || !sw.victims?.length) return null;
    if (this.doc.last[t.code] === sw.id) return null;
    const pid = sw.winner.playerId;
    if (!this.store.players[pid]) return null;
    const at = sw.at || this.now();
    let pairKey = null;
    if (sw.victims.length === 1) {
      const vid = sw.victims[0]?.playerId;
      if (vid) {
        pairKey = `${level.id}:${pid < vid ? `${pid}|${vid}` : `${vid}|${pid}`}`;
        if (this.doc.pairLast[pairKey] && at - this.doc.pairLast[pairKey] < HEADSUP_CUP_COOLDOWN_MS) {
          this.doc.last[t.code] = sw.id;
          this.save();
          return null;
        }
      }
    }
    const seat = t.seats[sw.winner.seat];
    const win = { id: sw.id, level: level.id, playerId: pid, name: sw.winner.name, at, victims: sw.victims.length, stack: seat?.playerId === pid ? seat.stack : null };
    this.doc.last[t.code] = sw.id;
    if (pairKey) this.doc.pairLast[pairKey] = at;
    this.doc.wins.push(win);
    if (this.doc.wins.length > KEEP_WINS) this.doc.wins.splice(0, this.doc.wins.length - KEEP_WINS);
    const mine = (this.doc.tally[pid] ||= {});
    mine[level.id] = (mine[level.id] || 0) + 1;
    this.save();
    return win;
  }

  nameOf(pid, fallback) { const p = this.store.players[pid]; return p && !p.hidden ? p.name : (fallback || 'A player'); }
  total(pid) { return Object.values(this.doc.tally[pid] || {}).reduce((a, n) => a + n, 0); }

  /** One player's trophy case: a cup count per level, in level order. */
  forPlayer(pid) {
    const mine = this.doc.tally[pid] || {};
    const levels = TOURNEY_LEVELS.map((l) => ({ id: l.id, tier: l.tier, name: l.name, wins: mine[l.id] || 0 }));
    const held = levels.filter((l) => l.wins > 0).length;
    const lastWin = [...this.doc.wins].reverse().find((w) => w.playerId === pid);
    return { total: this.total(pid), levels, grandSlam: held === levels.length, last: lastWin ? { level: lastWin.level, at: lastWin.at } : null };
  }

  /** How the Hall draws a champion: name plus the avatar payload the client's Bust renders (null once a player is gone). */
  who(pid, fallback) {
    const p = this.store.players[pid];
    return { playerId: pid, name: this.nameOf(pid, fallback), avatar: p && !p.hidden ? (this.service?.avatars?.info?.(p) ?? null) : null };
  }

  /** The Hall of Champions: for each level, who holds the cup now, who has taken it most, and the recent roll of honour. */
  hall() {
    const levels = TOURNEY_LEVELS.map((l) => {
      const wins = this.doc.wins.filter((w) => w.level === l.id);
      const reign = wins.at(-1) || null;
      const counts = {};
      for (const [pid, by] of Object.entries(this.doc.tally)) if (by[l.id]) counts[pid] = by[l.id];
      // Most recent win per player at this level, for tie-breaks (wins older than the kept history sort last).
      const lastAt = {};
      for (const w of wins) lastAt[w.playerId] = Math.max(lastAt[w.playerId] || 0, w.at || 0);
      const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1] || (lastAt[b[0]] || 0) - (lastAt[a[0]] || 0) || a[0].localeCompare(b[0]));
      const top = ranked[0] || null;
      // Co-leaders: everyone level with the top count. The first is the one whose latest win is newest.
      const leaders = top ? ranked.filter(([, n]) => n === top[1]).map(([pid, n]) => ({ ...this.who(pid), wins: n, lastAt: lastAt[pid] || null })) : [];
      const roll = [];
      for (const w of [...wins].reverse()) {
        if (roll.length >= 8) break;
        roll.push({ ...this.who(w.playerId, w.name), at: w.at, victims: w.victims });
      }
      return {
        id: l.id, tier: l.tier, name: l.name, blurb: l.blurb,
        wins: Object.values(counts).reduce((a, n) => a + n, 0),
        reigning: reign ? { ...this.who(reign.playerId, reign.name), at: reign.at, victims: reign.victims } : null,
        most: top ? { ...this.who(top[0]), wins: top[1] } : null,
        leaders,
        roll,
      };
    });
    const grandSlams = Object.keys(this.doc.tally).filter((pid) => TOURNEY_LEVELS.every((l) => this.doc.tally[pid][l.id] > 0))
      .map((pid) => ({ ...this.who(pid), wins: this.total(pid) }));
    return { levels, grandSlams };
  }

  /** What a table view shows the winner: the "you took the table" card. Null for anyone else or an old sweep. */
  winCard(t, playerId) {
    const sw = t?.sweep;
    const level = t?.tourney ? tourneyLevel(t.tourney) : null;
    if (!level || !sw || sw.winner?.playerId !== playerId || !sw.victims?.length) return null;
    if (this.now() - (sw.at || 0) > FRESH_MS) return null;
    const wins = this.doc.tally[playerId]?.[level.id] || 0;
    if (!wins) return null; // not recorded (yet): no card
    const held = Object.values(this.doc.tally[playerId] || {}).filter((n) => n > 0).length;
    return { id: sw.id, level: level.id, tier: level.tier, name: level.name, victims: sw.victims.length, wins, first: wins === 1, grandSlam: held === TOURNEY_LEVELS.length };
  }
}
