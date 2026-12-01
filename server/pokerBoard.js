// The poker leaderboard and the Roly Polyex.
//
// Two rankings, both Hold'em only:
//   hands won : lifetime `stats.handsWon` (server/accounts.js recordHand, counted once per hand since stats began; practice
//               hands against bots never count).
//   money won : net poker winnings. For every money-backed table (`t.econ`) the player ever sat at: chips on the table now
//               + cash-outs - buy-ins, from the table's own ledger (the same number the Money leaderboard calls Poker).
//               Finished tables stay on disk, so past hands count; nothing here is estimated or reconstructed.
// The Roly Polyex goes to whoever leads the money ranking, hands won breaking a tie, and only while that net is above zero.
// It changes hands only after a hand finishes, only when someone is strictly ahead of the holder (a dead heat keeps it),
// and every change is written down so each player sees it once, gained or lost, even if they were offline.
const KEEP_EVENTS = 40;
const NEWS_MS = 48 * 3600e3; // the global announcement stays up this long for people who have not seen it
const cents = (n) => Math.round(n * 100) / 100;

export class PokerBoard {
  constructor({ store, now, eligible = () => true }) {
    this.store = store; this.now = now; this.eligible = eligible;
    this.doc = store.loadDoc('rolypolyex', { holder: null, since: null, seq: 0, events: [], pending: {}, seen: {} });
    this.doc.events ||= []; this.doc.pending ||= {}; this.doc.seen ||= {};
  }
  save() { this.store.saveDoc('rolypolyex', this.doc); }

  /** Money-backed poker net per player, from every table ledger. */
  nets() {
    const out = {};
    for (const t of this.store.allTables()) {
      if (!t.econ || !t.ledger) continue;
      for (const [pid, l] of Object.entries(t.ledger)) {
        const i = t.seats.findIndex((s) => s && s.playerId === pid);
        const hp = t.hand?.players?.[i];
        const onTable = i >= 0 ? t.seats[i].stack + (hp?.playerId === pid ? (hp.total || 0) + (t.hand.blinds?.[i] || 0) : 0) : 0;
        out[pid] = (out[pid] || 0) + onTable + l.cashOut - l.buyIn;
      }
    }
    return out;
  }
  /** Everyone who has played a hand, with both numbers. */
  rows() {
    const nets = this.nets();
    return Object.values(this.store.players)
      .filter((p) => !p.hidden && this.eligible(p) && ((p.stats?.handsPlayed || 0) > 0 || nets[p.id] !== undefined))
      .map((p) => ({ id: p.id, name: p.name, player: p, handsWon: p.stats?.handsWon || 0, handsPlayed: p.stats?.handsPlayed || 0, net: cents(nets[p.id] || 0), biggestPot: p.stats?.biggestPot || 0 }));
  }
  static byMoney(a, b) { return b.net - a.net || b.handsWon - a.handsWon || a.name.localeCompare(b.name) || a.id.localeCompare(b.id); }
  static byHands(a, b) { return b.handsWon - a.handsWon || b.net - a.net || a.name.localeCompare(b.name) || a.id.localeCompare(b.id); }
  ranked() {
    const rows = this.rows();
    return { money: [...rows].sort(PokerBoard.byMoney), hands: [...rows].sort(PokerBoard.byHands) };
  }
  /** Who would hold it right now, ignoring who holds it. */
  leader(money = this.ranked().money) {
    const top = money[0];
    return top && top.net > 0 && top.handsWon > 0 ? top : null;
  }

  /** Re-check after a finished hand (and at boot). Hands the watch over when someone is strictly ahead. */
  update() {
    const { money } = this.ranked();
    const top = this.leader(money), held = this.doc.holder, heldRow = held ? money.find((r) => r.id === held) : null;
    const heldOk = !!heldRow && heldRow.net > 0;
    let next = held;
    if (!top) next = heldOk ? held : null;
    else if (!heldOk) next = top.id;
    else if (top.id !== held && (top.net > heldRow.net || (top.net === heldRow.net && top.handsWon > heldRow.handsWon))) next = top.id;
    if (next === held) return null;
    const row = (id) => money.find((r) => r.id === id);
    const e = { id: ++this.doc.seq, at: this.now(), from: held || null, to: next || null,
      fromName: held ? (this.store.players[held]?.name || row(held)?.name || 'Somebody') : null, toName: next ? row(next).name : null,
      toNet: next ? row(next).net : null, fromNet: held ? (heldRow?.net ?? null) : null, toHands: next ? row(next).handsWon : null };
    this.doc.holder = next; this.doc.since = e.at;
    this.doc.events = [...this.doc.events, e].slice(-KEEP_EVENTS);
    if (e.to) (this.doc.pending[e.to] ||= []).push({ id: e.id, kind: 'gain' });
    if (e.from) (this.doc.pending[e.from] ||= []).push({ id: e.id, kind: 'loss' });
    for (const k of Object.keys(this.doc.pending)) this.doc.pending[k] = this.doc.pending[k].slice(-6);
    this.save();
    this.onChange?.(e);
    return e;
  }

  holder() { return this.doc.holder; }
  isHolder(pid) { return !!pid && this.doc.holder === pid; }
  event(id) { return this.doc.events.find((e) => e.id === id) || null; }
  /** What /me carries: the moment this player has not seen yet (gain or loss), or the plain announcement. */
  viewFor(pid) {
    const holder = this.doc.holder ? { id: this.doc.holder, name: this.store.players[this.doc.holder]?.name || '', since: this.doc.since } : null;
    const mine = (this.doc.pending[pid] || [])[0];
    const e = mine ? this.event(mine.id) : null;
    const moment = e ? { id: e.id, kind: mine.kind, at: e.at, from: e.fromName, to: e.toName, toNet: e.toNet, fromNet: e.fromNet, toHands: e.toHands, vacant: !e.to } : null;
    const last = this.doc.events[this.doc.events.length - 1];
    const seen = this.doc.seen[pid] || 0;
    const news = !moment && last && last.id > seen && this.now() - last.at < NEWS_MS && last.to !== pid && last.from !== pid
      ? { id: last.id, at: last.at, from: last.fromName, to: last.toName, vacant: !last.to } : null;
    return { holder, ...(moment ? { moment } : {}), ...(news ? { news } : {}) };
  }
  /** "momentId:newsId", so a page can tell cheaply whether /me is stale (the Shell's one-minute poll). */
  signal(pid) { const v = this.viewFor(pid); return `${v.moment?.id || 0}:${v.news?.id || 0}`; }
  /** Seen it: clears this player's moment (one at a time) and the announcement up to that event. */
  ack(pid, id) {
    const list = this.doc.pending[pid] || [];
    this.doc.pending[pid] = list.filter((x) => x.id !== id);
    if (!this.doc.pending[pid].length) delete this.doc.pending[pid];
    this.doc.seen[pid] = Math.max(this.doc.seen[pid] || 0, Number(id) || 0);
    this.save();
  }
  /** The table view's small note: who holds it and when it last changed. */
  tableView() {
    const last = this.doc.events[this.doc.events.length - 1];
    return { holder: this.doc.holder, at: last?.at || 0, ...(last && this.now() - last.at < 120e3 ? { line: last.to ? `${last.toName} took the Roly Polyex${last.fromName ? ` from ${last.fromName}` : ''}.` : `${last.fromName} lost the Roly Polyex.` } : {}) };
  }
  /** The page: both rankings, who holds the watch, and where the numbers come from. */
  board(meId = null) {
    const { money, hands } = this.ranked();
    const shape = (r) => ({ id: r.id, name: r.name, handsWon: r.handsWon, handsPlayed: r.handsPlayed, net: r.net, biggestPot: r.biggestPot, avatar: this.avatarOf?.(r.player) || null });
    return { me: meId, holder: this.doc.holder, since: this.doc.since, money: money.slice(0, 50).map(shape), hands: hands.slice(0, 50).map(shape),
      leaderRule: 'Most money won (net poker winnings), hands won breaks a tie.' };
  }
}
