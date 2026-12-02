// The poker leaderboard and its three watches: the Roly Polyex (1st), the Grand Cicada (2nd), and the Casi-roach (last).
//
// Two rankings, both Hold'em only:
//   hands won : lifetime `stats.handsWon` (server/accounts.js recordHand, counted once per hand since stats began; practice
//               hands against bots never count).
//   money won : net poker winnings. For every money-backed table (`t.econ`) the player ever sat at: chips on the table now
//               + cash-outs - buy-ins, from the table's own ledger (the same number the Money leaderboard calls Poker).
//               Finished tables stay on disk, so past hands count; nothing here is estimated or reconstructed.
// The Roly Polyex goes to whoever leads the money ranking, hands won breaking a tie, and only while that net is above zero.
// The Grand Cicada goes to the runner-up, under the same rule, and never to the Roly Polyex holder.
// The Casi-roach goes to last place on the money ranking, among players who have a ledger on at least one bankroll-backed
// table, and never to whoever is already wearing the Roly Polyex or the Grand Cicada. A challenger must be strictly worse
// (lower net, then fewer hands won); a dead heat keeps it.
// A watch changes hands only after a hand finishes (and at boot). Every change is written down so each player sees it once,
// even if they were offline. One update can move more than one watch; that is one event, so a player who swaps places is
// not told twice.
const KEEP_EVENTS = 40;
const NEWS_MS = 48 * 3600e3; // the global announcement stays up this long for people who have not seen it
const cents = (n) => Math.round(n * 100) / 100;

export class PokerBoard {
  constructor({ store, now, eligible = () => true }) {
    this.store = store; this.now = now; this.eligible = eligible;
    this.doc = store.loadDoc('rolypolyex', { holder: null, since: null, second: null, secondSince: null, last: null, lastSince: null, seq: 0, events: [], pending: {}, seen: {} });
    this.doc.events ||= []; this.doc.pending ||= {}; this.doc.seen ||= {};
    if (this.doc.second === undefined) this.doc.second = null;
    if (this.doc.secondSince === undefined) this.doc.secondSince = null;
    if (this.doc.last === undefined) this.doc.last = null;
    if (this.doc.lastSince === undefined) this.doc.lastSince = null;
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
  /** Everyone who has played a hand, with both numbers. `econ` means they have a bankroll-backed table ledger. */
  rows() {
    const nets = this.nets();
    return Object.values(this.store.players)
      .filter((p) => !p.hidden && this.eligible(p) && ((p.stats?.handsPlayed || 0) > 0 || nets[p.id] !== undefined))
      .map((p) => ({ id: p.id, name: p.name, player: p, handsWon: p.stats?.handsWon || 0, handsPlayed: p.stats?.handsPlayed || 0, net: cents(nets[p.id] || 0), biggestPot: p.stats?.biggestPot || 0, econ: nets[p.id] !== undefined }));
  }
  static byMoney(a, b) { return b.net - a.net || b.handsWon - a.handsWon || a.name.localeCompare(b.name) || a.id.localeCompare(b.id); }
  static byHands(a, b) { return b.handsWon - a.handsWon || b.net - a.net || a.name.localeCompare(b.name) || a.id.localeCompare(b.id); }
  ranked() {
    const rows = this.rows();
    return { money: [...rows].sort(PokerBoard.byMoney), hands: [...rows].sort(PokerBoard.byHands) };
  }
  /** Who would hold the Roly Polyex right now, ignoring who holds it. */
  leader(money = this.ranked().money) {
    const top = money[0];
    return top && top.net > 0 && top.handsWon > 0 ? top : null;
  }
  /** Who would wear the Grand Cicada: first eligible runner-up after `firstId`. */
  runnerUp(money = this.ranked().money, firstId = this.doc.holder) {
    return money.find((r) => r.id !== firstId && r.net > 0 && r.handsWon > 0) || null;
  }
  /** Who would wear the Casi-roach: last on the money board among bankroll-backed players, never 1st or 2nd. */
  trailer(money = this.ranked().money, firstId = this.doc.holder, secondId = this.doc.second) {
    const econ = money.filter((r) => r.econ);
    if (econ.length < 2) return null; // last place needs a field: a lone player is not "last"
    const elig = econ.filter((r) => r.id !== firstId && r.id !== secondId);
    return elig.length ? elig[elig.length - 1] : null;
  }
  /** A challenger is strictly ahead of the holder on money, then hands won. */
  ahead(challenger, held) {
    return !!challenger && !!held && (challenger.net > held.net || (challenger.net === held.net && challenger.handsWon > held.handsWon));
  }
  /** A challenger is strictly worse than the Casi-roach holder: lower net, then fewer hands won. */
  worse(challenger, held) {
    return !!challenger && !!held && (challenger.net < held.net || (challenger.net === held.net && challenger.handsWon < held.handsWon));
  }

  /**
   * Re-check after a finished hand (and at boot). Hands either watch over when someone is strictly ahead (or, for the
   * Casi-roach, strictly worse). Returns the event if anything moved, or null.
   */
  update() {
    const { money } = this.ranked();
    const row = (id) => (id ? money.find((r) => r.id === id) : null);
    const nameOf = (id) => (id ? (this.store.players[id]?.name || row(id)?.name || 'Somebody') : null);

    const top = this.leader(money), held = this.doc.holder, heldRow = row(held);
    const heldOk = !!heldRow && heldRow.net > 0;
    let next = held;
    if (!top) next = heldOk ? held : null;
    else if (!heldOk) next = top.id;
    else if (top.id !== held && this.ahead(top, heldRow)) next = top.id;

    const secondCand = this.runnerUp(money, next), held2 = this.doc.second, held2Row = row(held2);
    const held2Ok = !!held2Row && held2Row.net > 0 && held2 !== next && (held2Row.handsWon > 0);
    let next2 = held2;
    if (!secondCand) next2 = held2Ok ? held2 : null;
    else if (!held2Ok) next2 = secondCand.id;
    else if (secondCand.id !== held2 && this.ahead(secondCand, held2Row)) next2 = secondCand.id;

    const lastCand = this.trailer(money, next, next2), heldL = this.doc.last, heldLRow = row(heldL);
    const heldLOk = !!heldLRow && heldLRow.econ && heldL !== next && heldL !== next2;
    let nextL = heldL;
    if (!lastCand) nextL = heldLOk ? heldL : null;
    else if (!heldLOk) nextL = lastCand.id;
    else if (lastCand.id !== heldL && this.worse(lastCand, heldLRow)) nextL = lastCand.id;

    const rolyMoved = next !== held, cicadaMoved = next2 !== held2, roachMoved = nextL !== heldL;
    if (!rolyMoved && !cicadaMoved && !roachMoved) return null;

    const pack = (from, to, fromRow) => ({
      from: from || null, to: to || null,
      fromName: nameOf(from), toName: to ? row(to).name : null,
      toNet: to ? row(to).net : null, fromNet: from ? (fromRow?.net ?? null) : null,
      toHands: to ? row(to).handsWon : null,
    });
    const roly = rolyMoved ? pack(held, next, heldRow) : null;
    const cicada = cicadaMoved ? pack(held2, next2, held2Row) : null;
    const roach = roachMoved ? pack(heldL, nextL, heldLRow) : null;
    const parts = [...(roly ? ['roly'] : []), ...(cicada ? ['cicada'] : []), ...(roach ? ['roach'] : [])];
    const watch = (parts[0] === 'roly' && parts[1] === 'cicada' && parts.length === 2) ? 'both' : parts.join('+');
    const e = { id: ++this.doc.seq, at: this.now(), watch,
      ...(roly || { from: null, to: null, fromName: null, toName: null, toNet: null, fromNet: null, toHands: null }),
      ...(cicada ? { secondFrom: cicada.from, secondTo: cicada.to, secondFromName: cicada.fromName, secondToName: cicada.toName, secondToNet: cicada.toNet, secondFromNet: cicada.fromNet, secondToHands: cicada.toHands } : {}),
      ...(roach ? { lastFrom: roach.from, lastTo: roach.to, lastFromName: roach.fromName, lastToName: roach.toName, lastToNet: roach.toNet, lastFromNet: roach.fromNet, lastToHands: roach.toHands } : {}) };

    if (rolyMoved) { this.doc.holder = next; this.doc.since = e.at; }
    if (cicadaMoved) { this.doc.second = next2; this.doc.secondSince = e.at; }
    if (roachMoved) { this.doc.last = nextL; this.doc.lastSince = e.at; }
    this.doc.events = [...this.doc.events, e].slice(-KEEP_EVENTS);

    const push = (pid, kind, which) => { if (!pid) return; (this.doc.pending[pid] ||= []).push({ id: e.id, kind, watch: which }); };
    if (roly) { push(roly.to, 'gain', 'roly'); push(roly.from, 'loss', 'roly'); }
    if (cicada) { push(cicada.to, 'gain', 'cicada'); push(cicada.from, 'loss', 'cicada'); }
    if (roach) { push(roach.to, 'gain', 'roach'); push(roach.from, 'loss', 'roach'); }
    for (const k of Object.keys(this.doc.pending)) this.doc.pending[k] = this.doc.pending[k].slice(-6);
    this.save();
    this.onChange?.(e);
    return e;
  }

  holder() { return this.doc.holder; }
  second() { return this.doc.second; }
  last() { return this.doc.last; }
  isHolder(pid) { return !!pid && this.doc.holder === pid; }
  isSecond(pid) { return !!pid && this.doc.second === pid; }
  isLast(pid) { return !!pid && this.doc.last === pid; }
  /** Which watch this player wears, if any. */
  watchKind(pid) { return this.isHolder(pid) ? 'roly' : this.isSecond(pid) ? 'cicada' : this.isLast(pid) ? 'roach' : null; }
  event(id) { return this.doc.events.find((e) => e.id === id) || null; }
  static eventWatch(e) { return e?.watch || 'roly'; }
  static moved(e) {
    const w = PokerBoard.eventWatch(e);
    if (w === 'both') return new Set(['roly', 'cicada']);
    return new Set(String(w).split('+').filter(Boolean));
  }

  /** What /me carries: the moment this player has not seen yet, or the plain announcement. */
  viewFor(pid) {
    const holder = this.doc.holder ? { id: this.doc.holder, name: this.store.players[this.doc.holder]?.name || '', since: this.doc.since } : null;
    const second = this.doc.second ? { id: this.doc.second, name: this.store.players[this.doc.second]?.name || '', since: this.doc.secondSince } : null;
    const last = this.doc.last ? { id: this.doc.last, name: this.store.players[this.doc.last]?.name || '', since: this.doc.lastSince } : null;
    const list = this.doc.pending[pid] || [];
    const first = list[0];
    const e = first ? this.event(first.id) : null;
    let moment = null;
    if (e) {
      const same = list.filter((x) => x.id === first.id);
      const tags = same.map((x) => `${x.watch || 'roly'}:${x.kind}`);
      let kind = first.kind, watch = first.watch || PokerBoard.eventWatch(e);
      if (tags.includes('roly:gain')) {
        kind = (tags.includes('cicada:loss') || tags.includes('roach:loss')) ? 'swap-up' : 'gain';
        watch = 'roly';
      } else if (tags.includes('cicada:gain') && tags.includes('roly:loss')) { kind = 'swap-down'; watch = 'both'; }
      else if (tags.includes('cicada:gain')) { kind = 'gain'; watch = 'cicada'; }
      else if (tags.includes('roach:gain')) { kind = 'gain'; watch = 'roach'; }
      else if (tags.includes('roly:loss')) { kind = 'loss'; watch = 'roly'; }
      else if (tags.includes('cicada:loss')) { kind = 'loss'; watch = 'cicada'; }
      else if (tags.includes('roach:loss')) { kind = 'loss'; watch = 'roach'; }
      moment = {
        id: e.id, kind, watch, at: e.at,
        from: e.fromName, to: e.toName, toNet: e.toNet, fromNet: e.fromNet, toHands: e.toHands, vacant: !e.to,
        secondFrom: e.secondFromName, secondTo: e.secondToName, secondToNet: e.secondToNet, secondFromNet: e.secondFromNet,
        secondToHands: e.secondToHands, secondVacant: e.secondTo === null || (e.watch === 'cicada' && !e.secondTo && !e.to),
        lastFrom: e.lastFromName, lastTo: e.lastToName, lastToNet: e.lastToNet, lastFromNet: e.lastFromNet,
        lastToHands: e.lastToHands, lastVacant: e.lastTo === null || (String(e.watch).includes('roach') && !e.lastTo && !e.to),
      };
      // A cicada-only or roach-only event stores its names on the second*/last* fields; surface them as from/to for the simple UI.
      if (watch === 'cicada' && kind !== 'swap-down' && kind !== 'swap-up') {
        moment = { ...moment, from: e.secondFromName, to: e.secondToName, toNet: e.secondToNet, fromNet: e.secondFromNet, toHands: e.secondToHands, vacant: !e.secondTo };
      }
      if (watch === 'roach') {
        moment = { ...moment, from: e.lastFromName, to: e.lastToName, toNet: e.lastToNet, fromNet: e.lastFromNet, toHands: e.lastToHands, vacant: !e.lastTo };
      }
    }
    const lastE = this.doc.events[this.doc.events.length - 1];
    const seen = this.doc.seen[pid] || 0;
    const involved = (ev, id) => {
      if (!ev || !id) return false;
      const w = PokerBoard.moved(ev);
      if (w.has('roly') && (ev.to === id || ev.from === id)) return true;
      if (w.has('cicada') && (ev.secondTo === id || ev.secondFrom === id)) return true;
      if (w.has('roach') && (ev.lastTo === id || ev.lastFrom === id)) return true;
      return false;
    };
    const news = !moment && lastE && lastE.id > seen && this.now() - lastE.at < NEWS_MS && !involved(lastE, pid)
      ? {
        id: lastE.id, at: lastE.at, watch: PokerBoard.eventWatch(lastE),
        from: lastE.fromName, to: lastE.toName, vacant: !lastE.to,
        secondFrom: lastE.secondFromName, secondTo: lastE.secondToName, secondVacant: lastE.watch === 'cicada' ? !lastE.secondTo : lastE.secondTo === null,
        lastFrom: lastE.lastFromName, lastTo: lastE.lastToName, lastVacant: String(lastE.watch).includes('roach') ? !lastE.lastTo : lastE.lastTo === null,
      } : null;
    return { holder, second, last, ...(moment ? { moment } : {}), ...(news ? { news } : {}) };
  }
  /** "momentId:newsId", so a page can tell cheaply whether /me is stale (the Shell's one-minute poll). */
  signal(pid) { const v = this.viewFor(pid); return `${v.moment?.id || 0}:${v.news?.id || 0}`; }
  /** Seen it: clears this player's moment for that event (all watches in it) and the announcement up to that event. */
  ack(pid, id) {
    const list = this.doc.pending[pid] || [];
    this.doc.pending[pid] = list.filter((x) => x.id !== id);
    if (!this.doc.pending[pid].length) delete this.doc.pending[pid];
    this.doc.seen[pid] = Math.max(this.doc.seen[pid] || 0, Number(id) || 0);
    this.save();
  }
  /** The table view's small note: who holds a watch and when it last changed. */
  tableView() {
    const last = this.doc.events[this.doc.events.length - 1];
    const fresh = last && this.now() - last.at < 120e3;
    let line;
    if (fresh) {
      const w = PokerBoard.moved(last);
      const rolyLine = last.to ? `${last.toName} took the Roly Polyex${last.fromName ? ` from ${last.fromName}` : ''}.` : (last.fromName ? `${last.fromName} lost the Roly Polyex.` : null);
      const cicadaLine = last.secondTo ? `${last.secondToName} is now the Number One Loser.`
        : (last.secondFromName ? `${last.secondFromName} lost the Grand Cicada.` : null);
      const roachLine = last.lastTo ? `The Casi-roach crawled onto ${last.lastToName}.`
        : (last.lastFromName ? `${last.lastFromName} is free of the Casi-roach.` : null);
      if (w.has('roly') && w.has('cicada') && last.from && last.from === last.secondTo) {
        line = `${last.toName} took the Roly Polyex from ${last.fromName}, who is now the Number One Loser.`;
        if (w.has('roach') && roachLine) line += ' ' + roachLine;
      } else if (w.has('roly') && last.secondFrom && last.secondFrom === last.to) {
        line = `${last.toName} took the Roly Polyex, trading up from the Grand Cicada.`;
        if (w.has('roach') && roachLine) line += ' ' + roachLine;
      } else {
        const bits = [];
        if (w.has('roly')) bits.push(rolyLine);
        if (w.has('cicada')) bits.push(cicadaLine);
        if (w.has('roach')) bits.push(roachLine);
        line = bits.filter(Boolean).join(' ');
      }
    }
    return { holder: this.doc.holder, second: this.doc.second, last: this.doc.last, at: last?.at || 0, watch: last ? PokerBoard.eventWatch(last) : null, ...(line ? { line } : {}) };
  }
  /** The page: both rankings, who holds each watch, and where the numbers come from. */
  board(meId = null) {
    const { money, hands } = this.ranked();
    const shape = (r) => ({ id: r.id, name: r.name, handsWon: r.handsWon, handsPlayed: r.handsPlayed, net: r.net, biggestPot: r.biggestPot, avatar: this.avatarOf?.(r.player) || null });
    return { me: meId, holder: this.doc.holder, since: this.doc.since, second: this.doc.second, secondSince: this.doc.secondSince,
      last: this.doc.last, lastSince: this.doc.lastSince,
      money: money.slice(0, 50).map(shape), hands: hands.slice(0, 50).map(shape),
      leaderRule: 'Most money won (net poker winnings), hands won breaks a tie.',
      secondRule: 'Second place, same rule: most money won after the leader, hands won breaks a tie.',
      lastRule: 'Last place on the money board, among anyone with a bankroll-backed Hold’em ledger, when at least two such players exist. Never the Roly Polyex or Grand Cicada holder. Someone has to finish strictly worse (lower net, then fewer hands won) to take the Casi-roach.' };
  }
}
