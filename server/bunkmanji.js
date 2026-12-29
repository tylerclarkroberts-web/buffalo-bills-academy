// Bunkmanji, server side: who has dug it up, their board and their curse (bunkmanji.json). Dice are rolled here.
// Nothing in here touches a bankroll or a payout; mine damage is applied by server/mines.js and server/valley/world.js.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { BOARD_GOAL, SPACES, applyRoll, clueFor, newBoard } from './engine/bunkmanji.js';

export class Bunkmanji {
  constructor({ store, now = Date.now, randInt = (n) => crypto.randomInt(n) }) {
    this.store = store; this.now = now; this.randInt = randInt;
    const doc = store.loadDoc('bunkmanji', null);
    this.doc = doc?.players ? doc : { players: {} };
  }
  save(id, rec) {
    const players = { ...this.doc.players };
    if (rec) players[id] = rec; else delete players[id];
    const next = { ...this.doc, players };
    this.store.saveDoc('bunkmanji', next); this.doc = next;
  }
  record(id) { return this.doc.players[id] || null; }
  cursed(id) { const r = this.record(id); return !!r?.foundAt && !r.completedAt; }
  view(id) {
    const r = this.record(id);
    return { found: !!r?.foundAt, completed: !!r?.completedAt, cursed: this.cursed(id), pos: r?.board.pos || 0, goal: BOARD_GOAL };
  }
  /** Dug up. Safe to repeat: the first find is the one that counts, and it never restarts a board. */
  discover(id, shaft) {
    if (!this.record(id)?.foundAt) this.save(id, { foundAt: this.now(), foundShaft: String(shaft), completedAt: null, board: newBoard(), curse: { totalEvents: 0, lastKind: null, lastAt: null } });
    return this.view(id);
  }
  mine(id) {
    const r = this.record(id);
    if (!r?.foundAt) throw new GameError('There is no such game.', 404);
    return r;
  }
  state(id) {
    const r = this.mine(id);
    return { bunkmanji: this.view(id), board: r.board, clue: clueFor(r.board), spaces: SPACES.map((s) => ({ name: s.name, move: s.move || 0, steal: !!s.steal })), events: r.curse.totalEvents };
  }
  roll(id) {
    const r = this.mine(id);
    if (r.completedAt) throw new GameError('You already survived Bunkmanji.', 409);
    if (r.board.status !== 'playing') throw new GameError('You are at the centre. Shout it.', 409);
    const dice = [1 + this.randInt(6), 1 + this.randInt(6)];
    this.save(id, { ...r, board: applyRoll(r.board, dice) });
    return this.state(id);
  }
  /** “BUNKMANJI!” Only from the centre. Lifts the curse for good. */
  finish(id) {
    const r = this.mine(id);
    if (!r.completedAt) {
      if (r.board.status === 'playing') throw new GameError('The drums are still going. Reach the centre first.', 409);
      this.save(id, { ...r, completedAt: this.now(), board: { ...r.board, status: 'won' } });
    }
    return this.state(id);
  }
  noteEvent(id, kind) {
    const r = this.record(id);
    if (r) this.save(id, { ...r, curse: { totalEvents: r.curse.totalEvents + 1, lastKind: kind, lastAt: this.now() } });
  }
  forget(id) { if (this.record(id)) this.save(id, null); }
}
