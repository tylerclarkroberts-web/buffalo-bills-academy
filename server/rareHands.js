import { bestHand } from './engine/evaluator.js';
// The Rare Hand leaderboard: every Full House, Four of a Kind, Straight Flush and Royal Flush that won a showdown at
// Hold'em, who made it, what it paid, and who it beat with what.
//
// Where the history comes from: each table keeps its last 300 log lines (server/engine/game.js MAX_LOG), and a closed
// table is slimmed to its last 50 plain-text lines two weeks after it closes. So the tables on disk only remember recent
// hands. This module reads whatever is still there, after every table change and at boot, and writes each rare hand it
// finds into rare-hands.json, keyed by table + hand + player. Once written, a record stays even after the table's log
// rolls over or is slimmed.
//
// Two kinds of evidence, best first:
//   frames : replay frames saved with log lines carry the finished hand (winners with player ids, shown cards and hand
//            names, the board). table.lastHand / table.lastShowdown carry the same for the latest hand, plus pots.
//   text   : the plain log lines ("Main pot (420): Joe wins 420 with Full House, ...", "Joe shows Jc Js (Full House, ...)").
//            Names are matched to player ids through the table's ledger.
// A hand read from text is upgraded in place if a frame for it turns up, and never downgraded.
//
// What counts: a player who won (or split) at least one contested pot at showdown with a rare hand. Practice tables
// against bots never count, the same rule as lifetime poker stats. Uncalled bets returned to the winner are not part of
// the pot.

/** The five cards that make the hand, from the two hole cards and the board. */
function bestFive(cards, board) {
  if (!Array.isArray(cards) || cards.length !== 2 || !Array.isArray(board) || board.length !== 5) return null;
  try { return bestHand([...cards, ...board]).cards.slice(); } catch { return null; }
}

export const TIERS = ['royal', 'straightFlush', 'quads', 'fullHouse'];
export const TIER_LABEL = { royal: 'Royal Flush', straightFlush: 'Straight Flush', quads: 'Four of a Kind', fullHouse: 'Full House' };
const TIER_RANK = { royal: 4, straightFlush: 3, quads: 2, fullHouse: 1 };
const cents = (n) => Math.round(n * 100) / 100;

/** 'Full House, Queens full of Tens' -> 'fullHouse'; null when the hand is not a rare one. */
export function tierOf(name) {
  if (typeof name !== 'string') return null;
  if (/^Royal Flush/.test(name)) return 'royal';
  if (/^Straight Flush/.test(name)) return 'straightFlush';
  if (/^Four of a Kind/.test(name)) return 'quads';
  if (/^Full House/.test(name)) return 'fullHouse';
  return null;
}

const HAND_NAME = String.raw`(?:Royal Flush|Straight Flush, [^;()]+?|(?:Four|Three) of a Kind, [^;()]+?|Full House, [^;()]+?|Flush, [^;()]+?|Straight, [^;()]+?|Two Pair, [^;()]+?|Pair of [^;()]+?|High Card, [^;()]+?)`;
const POT_LINE = new RegExp(String.raw`^(Main pot|Side pot \d+) \(([\d.]+)\): (.+)$`);
const WIN_PART = new RegExp(String.raw`^(.+) wins ([\d.]+) with (${HAND_NAME})$`);
const SHOW_LINE = new RegExp(String.raw`^(.+) shows ((?:[2-9TJQKA][cdhs] ?){1,2})\((${HAND_NAME})\)$`);
const BOARD_LINE = /^(Flop|Turn|River): ((?:[2-9TJQKA][cdhs] ?)+)$/;
const CARD = /^[2-9TJQKA][cdhs]$/;

function blankHand(number) {
  return { number, pots: [], potsFrom: null, shown: new Map(), board: null, boardFrom: null, endedAt: null, firstAt: null, seats: new Map(), evidence: 'text', structPots: null, winnerAmounts: null };
}

/** Everything the table still remembers about each finished hand, merged from frames, lastHand/lastShowdown and text. */
export function readTableHands(t) {
  const hands = new Map();
  const H = (n) => { if (!hands.has(n)) hands.set(n, blankHand(n)); return hands.get(n); };
  const nameToId = new Map();
  const ambiguous = new Set();
  const noteName = (name, id) => {
    if (!name || !id) return;
    if (nameToId.has(name) && nameToId.get(name) !== id) ambiguous.add(name);
    else nameToId.set(name, id);
  };
  for (const [id, l] of Object.entries(t.ledger || {})) noteName(l?.name, id);
  for (const s of t.seats || []) if (s && !s.bot) noteName(s.name, s.playerId);

  const takeResult = (lh, source) => {
    if (!lh || !Number.isInteger(lh.number)) return;
    const h = H(lh.number);
    if (lh.endedAt && (!h.endedAt || source === 'last')) h.endedAt = lh.endedAt;
    if (Array.isArray(lh.board) && lh.board.length && (h.boardFrom !== 'frame' || source === 'last')) { h.board = lh.board.slice(); h.boardFrom = 'frame'; }
    for (const [seat, s] of Object.entries(lh.shown || {})) {
      if (!s || s.voluntary || !s.hand) { if (s?.playerId) { noteName(s.name, s.playerId); h.seats.set(+seat, s.playerId); } continue; }
      if (s.playerId) { noteName(s.name, s.playerId); h.seats.set(+seat, s.playerId); }
      const prev = h.shown.get(s.name);
      h.shown.set(s.name, { name: s.name, playerId: s.playerId || prev?.playerId || null, seat: +seat, cards: s.cards ? s.cards.slice() : prev?.cards || null, hand: s.hand, best: s.best ? s.best.slice() : prev?.best || null });
    }
    for (const w of lh.winners || []) if (w && w.playerId) { noteName(w.name, w.playerId); h.seats.set(w.seat, w.playerId); }
    if (!Array.isArray(lh.pots) && Array.isArray(lh.winners) && lh.winners.length && lh.winners.every((w) => w && w.hand)) {
      // Replay frames carry no pot breakdown. With no side pot in the log, the contested pot is what the winners took
      // (less any uncalled bet the log says came back).
      lh = { ...lh, pots: [{ amount: lh.winners.reduce((a, w) => a + (w.amount || 0), 0), winners: lh.winners.map((w) => w.seat) }], frameOnly: true };
    }
    if (Array.isArray(lh.pots) && lh.pots.length && Array.isArray(lh.winners)) {
      const contested = lh.pots.filter((p) => !p.uncalled);
      const pots = contested.map((p, i) => ({ label: i === 0 ? 'Main pot' : `Side pot ${i}`, amount: p.amount, winners: (p.winners || []).map((seat) => ({ seat })) }));
      if (pots.length && lh.frameOnly) { h.framePots = pots; }
      else if (pots.length) { h.structPots = pots; h.winnerAmounts = Object.fromEntries(lh.winners.map((w) => [w.seat, w.amount])); h.winnerHands = Object.fromEntries(lh.winners.map((w) => [w.seat, w.hand])); }
    }
    h.evidence = 'frame';
  };

  for (const e of t.log || []) {
    const text = String(e.text || '');
    if (!Number.isInteger(e.hand)) continue;
    const h = H(e.hand);
    const lh = e.frame?.lastHand;
    if (lh && lh.number === e.hand) takeResult(lh, 'frame');
    let m;
    if ((m = text.match(POT_LINE))) {
      const parts = m[3].split('; ').map((p) => p.match(WIN_PART)).filter(Boolean);
      if (parts.length) {
        if (h.potsFrom !== 'text') { h.pots = []; h.potsFrom = 'text'; }
        if (!h.pots.some((p) => p.label === m[1])) h.pots.push({ label: m[1], amount: Number(m[2]), winners: parts.map((p) => ({ name: p[1], amount: Number(p[2]), hand: p[3] })) });
      }
    } else if ((m = text.match(SHOW_LINE))) {
      const cards = m[2].trim().split(/\s+/).filter((c) => CARD.test(c));
      const prev = h.shown.get(m[1]);
      h.shown.set(m[1], { name: m[1], playerId: prev?.playerId || null, seat: prev?.seat ?? null, cards: prev?.cards || cards, hand: m[3], best: prev?.best || null });
    } else if ((m = text.match(/^Uncalled bet returned to .+: ([\d.]+)$/))) {
      h.uncalled = (h.uncalled || 0) + Number(m[1]);
    } else if (/^Side pot \d+/.test(text)) {
      h.sawSidePot = true;
    } else if ((m = text.match(BOARD_LINE))) {
      const cards = m[2].trim().split(/\s+/);
      if (h.boardFrom !== 'frame' && (!h.board || cards.length >= h.board.length)) { h.board = cards; h.boardFrom = 'text'; }
    }
    if (e.t && !h.firstAt) h.firstAt = e.t;
    if (e.t && /^Pot pushed$/.test(text)) h.endedAt = h.endedAt || e.t;
  }
  if (t.lastHand) takeResult(t.lastHand, 'last');
  if (t.lastShowdown && Array.isArray(t.lastShowdown.reveals)) {
    const sd = t.lastShowdown;
    takeResult({ number: sd.number, board: sd.board, endedAt: sd.endedAt, shown: Object.fromEntries(sd.reveals.map((r) => [r.seat, r])) }, 'frame');
  }

  for (const h of hands.values()) {
    const seatName = (seat) => [...h.shown.values()].find((x) => x.seat === seat)?.name || null;
    for (const s of h.shown.values()) if (!s.playerId && !ambiguous.has(s.name)) s.playerId = nameToId.get(s.name) || null;
    // Pot lines that rolled out of the log but whose result survives in lastHand: rebuild them from the structured pots.
    if (!h.pots.length && !h.structPots && h.framePots?.length) {
      if (h.sawSidePot) h.framePots = null; // a side pot we can no longer read: don't guess the split
      h.structPots = h.framePots;
      const back = h.uncalled || 0;
      if (back && h.structPots.length === 1) h.structPots = [{ ...h.structPots[0], amount: h.structPots[0].amount - back }];
    }
    if (!h.pots.length && h.structPots) {
      h.pots = h.structPots.map((p) => ({ label: p.label, amount: p.amount, winners: p.winners.map((w) => {
        const seat = w.seat; const pid = h.seats.get(seat) || null;
        const s = [...h.shown.values()].find((x) => x.seat === seat);
        const name = s?.name || seatName(seat) || (pid ? [...nameToId.entries()].find(([, id]) => id === pid)?.[0] : null);
        const single = p.winners.length === 1 && h.winnerAmounts?.[seat] != null;
        return { seat, playerId: pid || s?.playerId || null, name, amount: single ? Math.min(h.winnerAmounts[seat], p.amount) : null, hand: h.winnerHands?.[seat] || s?.hand || null };
      }) }));
      h.potsFrom = 'struct';
    }
    for (const p of h.pots) for (const w of p.winners) {
      if (w.playerId) continue;
      const s = h.shown.get(w.name);
      w.playerId = s?.playerId || (!ambiguous.has(w.name) ? nameToId.get(w.name) : null) || null;
    }
  }
  return hands;
}

/** Rare-hand records for one table: one per player per hand, only for contested pots won with a rare hand. */
export function rareHandsOfTable(t) {
  if (!t || t.bots) return [];
  const out = [];
  for (const h of readTableHands(t).values()) {
    if (!h.pots.length) continue;
    const byPlayer = new Map();
    h.pots.forEach((p, pi) => {
      const share = p.winners.length;
      for (const w of p.winners) {
        const tier = tierOf(w.hand);
        if (!tier || !w.name) continue;
        const key = w.playerId || `name:${w.name}`;
        const rec = byPlayer.get(key) || { w, tier, pots: [], won: 0, split: false, coWinners: new Set(), potIdx: new Set() };
        const amount = w.amount != null ? w.amount : p.amount / share;
        rec.pots.push({ label: p.label, amount: p.amount, won: cents(amount), split: share > 1 });
        rec.won += amount;
        if (share > 1) { rec.split = true; for (const o of p.winners) if (o !== w && o.name) rec.coWinners.add(o.name); }
        rec.potIdx.add(pi);
        byPlayer.set(key, rec);
      }
    });
    for (const rec of byPlayer.values()) {
      const w = rec.w;
      const me = h.shown.get(w.name);
      const winnersOfMyPots = new Set();
      for (const pi of rec.potIdx) for (const o of h.pots[pi].winners) winnersOfMyPots.add(o.name);
      const allWinners = new Set(h.pots.flatMap((p) => p.winners.map((x) => x.name)));
      const beat = [];
      for (const s of h.shown.values()) {
        if (s.name === w.name || winnersOfMyPots.has(s.name)) continue;
        beat.push({ name: s.name, playerId: s.playerId || null, hand: s.hand, cards: s.cards || null, ...(allWinners.has(s.name) ? { wonSidePot: true } : {}) });
      }
      const tied = [...rec.coWinners].map((name) => { const s = h.shown.get(name); return { name, playerId: s?.playerId || null, hand: s?.hand || null, cards: s?.cards || null }; });
      out.push({
        id: `${t.code}:${h.number}:${w.playerId || w.name}`,
        code: t.code, table: t.name || t.code, hand: h.number, at: h.endedAt || h.firstAt || null,
        playerId: w.playerId || me?.playerId || null, name: w.name,
        tier: rec.tier, handName: w.hand, cards: me?.cards || null, best: me?.best || bestFive(me?.cards, h.board), board: h.board && h.board.length === 5 ? h.board : (h.board || null),
        won: cents(rec.won), pot: cents(rec.pots.reduce((a, p) => a + p.amount, 0)), split: rec.split, pots: rec.pots,
        tied, beat, showdown: h.shown.size,
        visibility: t.visibility === 'private' ? 'private' : 'public',
        evidence: h.evidence === 'frame' || h.potsFrom === 'struct' ? 'frame' : 'text',
      });
    }
  }
  return out;
}

export class RareHands {
  constructor({ store, now = Date.now, eligible = () => true, avatarOf = () => null }) {
    this.store = store; this.now = now; this.eligible = eligible; this.avatarOf = avatarOf;
    const doc = store.loadDoc('rare-hands', null);
    this.doc = doc && typeof doc === 'object' && doc.hands && typeof doc.hands === 'object' ? doc : { version: 1, hands: {} };
    this.scanAll();
  }
  save() { this.store.saveDoc('rare-hands', this.doc); }

  /** Merge records found on one table. Returns how many were added or upgraded. */
  scanTable(t) {
    let changed = 0;
    for (const rec of rareHandsOfTable(t)) {
      const old = this.doc.hands[rec.id];
      // The same hand recorded earlier under a name key (no id known then) and now with an id: keep one.
      const nameKey = `${t.code}:${rec.hand}:${rec.name}`;
      if (!old && rec.playerId && this.doc.hands[nameKey]) { this.doc.hands[rec.id] = { ...this.doc.hands[nameKey], ...rec }; delete this.doc.hands[nameKey]; changed++; continue; }
      if (!old) { this.doc.hands[rec.id] = rec; changed++; continue; }
      const merged = { ...old };
      for (const k of ['playerId', 'cards', 'best', 'board', 'at']) if (!merged[k] && rec[k]) merged[k] = rec[k];
      if (old.evidence !== 'frame' && rec.evidence === 'frame') Object.assign(merged, rec, { at: rec.at || old.at, cards: rec.cards || old.cards, board: rec.board || old.board });
      if (!(merged.beat || []).length && rec.beat.length) merged.beat = rec.beat;
      merged.beat = (merged.beat || []).map((b) => { const n = rec.beat.find((x) => x.name === b.name); return n && !b.playerId && n.playerId ? { ...b, playerId: n.playerId } : b; });
      if (rec.table && rec.table !== merged.table) merged.table = rec.table;
      if (JSON.stringify(merged) !== JSON.stringify(old)) { this.doc.hands[rec.id] = merged; changed++; }
    }
    return changed;
  }
  scanAll() {
    let changed = 0;
    for (const r of Object.values(this.doc.hands)) if (!r.best) { const b = bestFive(r.cards, r.board); if (b) { r.best = b; changed++; } }
    for (const t of this.store.allTables()) { try { changed += this.scanTable(t); } catch (e) { console.error('[rare-hands] scan', t?.code, e?.message || e); } }
    if (changed || !this.store.loadDoc('rare-hands', null)) this.save();
    return changed;
  }
  /** After a table changes (a hand finished, cards were shown). */
  onTable(t) {
    if (!t || t.bots) return;
    try { if (this.scanTable(t)) this.save(); } catch (e) { console.error('[rare-hands] scan', t?.code, e?.message || e); }
  }

  playerOk(id) {
    const p = id ? this.store.players[id] : null;
    return !!p && !p.hidden && this.eligible(p);
  }

  board(meId = null) {
    const players = this.store.players;
    const who = (id, name) => {
      const p = id ? players[id] : null;
      return { id: p ? id : null, name: p?.name || name, avatar: p ? this.avatarOf(p) : null };
    };
    const recs = Object.values(this.doc.hands).filter((r) => this.playerOk(r.playerId))
      .sort((a, b) => (b.at || 0) - (a.at || 0) || b.hand - a.hand);
    const rows = new Map();
    for (const r of recs) {
      const row = rows.get(r.playerId) || { ...who(r.playerId, r.name), count: 0, tiers: { royal: 0, straightFlush: 0, quads: 0, fullHouse: 0 }, totalWon: 0, biggest: 0, best: null };
      row.count++; row.tiers[r.tier]++; row.totalWon = cents(row.totalWon + r.won); row.biggest = Math.max(row.biggest, r.pot);
      if (!row.best || TIER_RANK[r.tier] > TIER_RANK[row.best]) row.best = r.tier;
      rows.set(r.playerId, row);
    }
    const leaderboard = [...rows.values()].sort((a, b) => b.count - a.count || TIER_RANK[b.best] - TIER_RANK[a.best] || b.totalWon - a.totalWon || a.name.localeCompare(b.name));
    const hands = recs.map((r) => ({
      id: r.id, code: r.visibility === 'private' ? null : r.code, table: r.table, hand: r.hand, at: r.at,
      player: who(r.playerId, r.name), tier: r.tier, handName: r.handName, cards: r.cards, best: r.best, board: r.board,
      won: r.won, pot: r.pot, split: r.split,
      tied: (r.tied || []).map((b) => ({ name: who(b.playerId, b.name).name, hand: b.hand, cards: b.cards })),
      beat: (r.beat || []).map((b) => ({ name: who(b.playerId, b.name).name, hand: b.hand, cards: b.cards, ...(b.wonSidePot ? { wonSidePot: true } : {}) })),
      showdown: r.showdown,
    }));
    const totals = { hands: new Set(recs.map((r) => `${r.code}:${r.hand}`)).size, records: recs.length, players: leaderboard.length,
      tiers: Object.fromEntries(TIERS.map((k) => [k, recs.filter((r) => r.tier === k).length])), biggest: recs.reduce((m, r) => Math.max(m, r.pot), 0) };
    return { leaderboard, hands, totals, tiers: TIER_LABEL, me: meId };
  }
}
