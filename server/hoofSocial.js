// The Hold'em highlights feed: big wins and big losses from finished Texas Hold'em hands in the last 24 hours.
// Tyler, Dec 31, 2026: "Make a curated poker feed that highlights the big wins and big losses in Holdem from the last
// few hours. All people to like, dislike, emoji, and comment on them." And: "Include private tables."
//
// What counts: a finished hand whose contested pot is strictly over $1,000 (the same bar and the same helper,
// contestedPot in server/bigHand.js, as the big-hand cutscenes), ended in the last FEED_WINDOW_MS, at a public or
// private table or a tourney. Bot practice tables never count.
//
// Where the hands come from: like the Rare Hand leaderboard (server/rareHands.js), each table's saved log. Every log
// line carries a public replay frame; the frame on the line that ends a hand carries that hand's result (winners with
// amounts, the board, and the cards shown at showdown). Contributions are rebuilt from the hand's action events, and
// each seat is matched to a player through the frames saved during that same hand. Hands found are written to
// hoof-social.json, so a hand stays in the feed after its table's log rolls over. Reactions and comments live in the
// same document and are pruned FEED_KEEP_MS after the hand ended.
//
// Cards: only hole cards shown at showdown are kept. Folded (mucked) hands are never stored in a frame, and a winner's
// voluntary show after everyone folded is left out too. Nothing here moves money.
import crypto from 'node:crypto';
import { contestedPot, BIG_POT_DOLLARS } from './bigHand.js';
import { bestHand, compareScores, CATEGORY } from './engine/evaluator.js';

/** On: the highlights feed is served and linked from the poker lobby. Off: every feed route is 404 and the link hides. */
export const HOOF_SOCIAL_LIVE = true;
/** Hands that ended within this long (the last 24 hours). */
export const FEED_WINDOW_MS = 24 * 60 * 60 * 1000;
/** A hand's ranking weight halves every 12 hours. */
export const FEED_RANK_HALF_LIFE_MS = 12 * 60 * 60 * 1000;
/** Hands, reactions and comments are kept this long after the hand ended, then pruned. */
export const FEED_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
/** Same bar as the big-hand animations: the contested pot must be strictly bigger than $1,000. */
export const FEED_MIN_POT = BIG_POT_DOLLARS;
export const FEED_MAX_ITEMS = 25;
export const FEED_EMOJIS = ['😂', '🔥', '😭', '🤡', '💀', '🫡'];
export const COMMENT_MAX = 280;
export const COMMENT_GAP_MS = 10 * 1000;
const DOC = 'hoof-social';
const cents = (n) => Math.round(n * 100) / 100;

export class FeedError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const DEAD_FIGHT = /^(.+) (?:was knocked out against|forfeited against) Guntrad: ([\d.]+) dead money goes into the pot$/;

/**
 * Finished hands a table still remembers, as feed records (unfiltered by pot or age).
 * Only hands whose start ("--- Hand #N ---") is still in the log are read, so contributions are complete.
 */
export function feedHandsOfTable(t) {
  if (!t || t.bots) return [];
  const log = Array.isArray(t.log) ? t.log : [];
  const byHand = new Map();
  for (const e of log) {
    if (!Number.isInteger(e?.hand)) continue;
    if (!byHand.has(e.hand)) byHand.set(e.hand, []);
    byHand.get(e.hand).push(e);
  }
  const out = [];
  for (const [n, lines] of byHand) {
    if (!lines.some((e) => e.ev?.k === 'hand' || /^--- Hand #\d+ ---/.test(String(e.text || '')))) continue;
    let result = null;
    for (const e of lines) { const lh = e.frame?.lastHand; if (lh && lh.number === n) result = lh; }
    if (!result && t.lastHand?.number === n) result = t.lastHand;
    if (!result || !Array.isArray(result.winners) || !result.winners.length) continue;
    const rec = buildHand(t, n, lines, result);
    if (rec) out.push(rec);
  }
  return out;
}

function buildHand(t, n, lines, result) {
  // Seat -> player, from frames saved during this hand (a seat can change hands between hands).
  const seatOf = new Map();
  const names = new Map();
  for (const e of lines) for (const s of e.frame?.seats || []) if (s?.playerId) { seatOf.set(s.seat, s.playerId); names.set(s.playerId, s.name); }
  for (const [id, l] of Object.entries(t.ledger || {})) if (l?.name && !names.has(id)) names.set(id, l.name);
  const nameToId = new Map();
  for (const e of lines) for (const s of e.frame?.seats || []) if (s?.playerId && s.name) nameToId.set(s.name, s.playerId);
  for (const [id, l] of Object.entries(t.ledger || {})) if (l?.name && !nameToId.has(l.name)) nameToId.set(l.name, id);

  const skipped = lines.some((e) => /straight to the flop/.test(String(e.text || '')));
  const put = {}; // everything each player put in, dead blinds and lost-fight money included (for net win/loss)
  const bet = {}; // what contestedPot sees: skipped-preflop blinds are dead money and not part of a player's bet
  const dealt = new Set();
  let allIn = false;
  let endedBy = null;
  let endedAt = null;
  const shown = new Map();
  let board = Array.isArray(result.board) ? result.board.slice() : [];
  for (const e of lines) {
    const text = String(e.text || '');
    const ev = e.ev;
    if (ev?.k === 'act') {
      const pid = seatOf.get(ev.seat);
      if (!pid) continue;
      dealt.add(pid);
      const amt = Number(ev.amt) || 0;
      put[pid] = (put[pid] || 0) + amt;
      if (!(skipped && ev.a === 'post')) bet[pid] = (bet[pid] || 0) + amt;
      if (ev.allIn || ev.a === 'allin') allIn = true;
    } else if (ev?.k === 'deal' && Array.isArray(ev.board) === false && Array.isArray(e.frame?.hand?.board)) {
      board = e.frame.hand.board.slice();
    }
    const dm = text.match(DEAD_FIGHT);
    if (dm) { const pid = nameToId.get(dm[1]); if (pid) put[pid] = (put[pid] || 0) + Number(dm[2]); }
    if (ev?.k === 'reveal' && !ev.voluntary && Array.isArray(ev.cards)) {
      const pid = ev.playerId || seatOf.get(ev.seat);
      if (pid) shown.set(pid, { cards: ev.cards.slice(), hand: ev.handName || null });
    }
    if (/\(everyone else folded\)/.test(text)) { endedBy = 'fold'; endedAt = e.t; }
    if (text === 'Pot pushed' || ev?.k === 'win' && ev.showdown) { endedBy = endedBy || 'showdown'; endedAt = endedAt || e.t; }
  }
  // Showdown cards from the result itself, when the reveal lines rolled out of the log. Voluntary shows are skipped.
  for (const [seat, s] of Object.entries(result.shown || {})) {
    if (!s || s.voluntary || !Array.isArray(s.cards)) continue;
    const pid = s.playerId || seatOf.get(+seat);
    if (pid && !shown.has(pid)) shown.set(pid, { cards: s.cards.slice(), hand: s.hand || null });
  }
  if (Array.isArray(result.board) && result.board.length >= board.length) board = result.board.slice();
  if (!endedBy) endedBy = shown.size ? 'showdown' : 'fold';
  endedAt = result.endedAt || endedAt;
  if (!endedAt) return null;

  const winners = result.winners.map((w) => ({ playerId: w.playerId || seatOf.get(w.seat), name: w.name, amount: Number(w.amount) || 0, seat: w.seat })).filter((w) => w.playerId);
  if (!winners.length) return null;
  const pot = cents(contestedPot(winners, bet));
  const wonBy = {};
  for (const w of winners) wonBy[w.playerId] = (wonBy[w.playerId] || 0) + w.amount;
  const ids = new Set([...dealt, ...Object.keys(put), ...winners.map((w) => w.playerId)]);
  const players = [...ids].map((id) => {
    const s = shown.get(id);
    return {
      playerId: id, name: names.get(id) || winners.find((w) => w.playerId === id)?.name || 'Player',
      put: cents(put[id] || 0), won: cents(wonBy[id] || 0), net: cents((wonBy[id] || 0) - (put[id] || 0)),
      cards: s ? s.cards : null, hand: s ? s.hand : null,
    };
  });
  // A split: one pot shared by two or more players.
  const pots = Array.isArray(result.pots) ? result.pots : null;
  let split = false;
  if (pots) split = pots.some((p) => !p.uncalled && (p.winners || []).length > 1);
  else split = lines.some((e) => /^(Main pot|Side pot \d+) \(/.test(String(e.text || '')) && String(e.text).includes('; '));
  // Side-pot winners who did not win the main pot are not "the" winner of the hand for the headline, but net decides anyway.
  return {
    id: `${t.code}:${n}`, code: t.code, table: t.name || t.code, hand: n, at: endedAt,
    visibility: t.visibility === 'public' ? 'public' : 'private', tourney: !!t.tourney,
    pot, endedBy, allIn, split, board, players,
  };
}

function categoryOf(p, board) {
  if (!p?.cards || p.cards.length !== 2 || !Array.isArray(board) || board.length < 3) return null;
  try { return bestHand([...p.cards, ...board]); } catch { return null; }
}

/** Tags for a feed hand: split, fold win, all-in, cooler, bad beat. */
export function tagsFor(h) {
  const tags = [];
  if (h.split) tags.push('split');
  if (h.endedBy === 'fold') tags.push('fold win');
  if (h.allIn) tags.push('all-in');
  if (h.endedBy === 'showdown' && h.board?.length === 5 && h.win && h.loss && h.win.cards && h.loss.cards) {
    const w = categoryOf(h.win, h.board); const l = categoryOf(h.loss, h.board);
    if (w && l) {
      if (l.score[0] >= CATEGORY.FULL_HOUSE) tags.push('bad beat');
      else if (w.score[0] >= CATEGORY.TWO_PAIR && l.score[0] >= CATEGORY.TWO_PAIR) tags.push('cooler');
    }
  }
  return tags;
}

/** Curated order: bigger pots first, newer hands first. score = pot x recency, halving every 12 hours (full, 1/2 at 12h, 1/4 at 24h). */
export function rankScore(h, now) {
  const age = Math.max(0, now - h.at);
  return h.pot * Math.pow(0.5, age / FEED_RANK_HALF_LIFE_MS);
}

export class HoofSocial {
  constructor({ store, now = Date.now, avatarOf = () => null, live = HOOF_SOCIAL_LIVE }) {
    this.store = store; this.now = now; this.avatarOf = avatarOf; this.live = live;
    const doc = store.loadDoc(DOC, null);
    this.doc = doc && typeof doc === 'object' ? doc : {};
    this.doc.version = 1;
    this.doc.hands ||= {}; this.doc.reactions ||= {}; this.doc.comments ||= {}; this.doc.lastComment ||= {};
    this.listeners = new Set();
    this.rev = 0;
    if (this.live) this.scanAll();
  }
  save() { this.store.saveDoc(DOC, this.doc); }
  changed() { this.rev++; for (const f of this.listeners) { try { f(this.rev); } catch { /* listener gone */ } } }
  listen(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  scanTable(t) {
    if (!this.live || !t || t.bots) return 0;
    let added = 0;
    const now = this.now();
    for (const h of feedHandsOfTable(t)) {
      if (!(h.pot > FEED_MIN_POT)) continue;
      if (now - h.at > FEED_KEEP_MS) continue;
      const old = this.doc.hands[h.id];
      if (!old) { this.doc.hands[h.id] = h; added++; continue; }
      // A voluntary show can land after the hand ends; it is never copied. Later showdown reveals cannot change.
      if (!old.players.some((p) => p.cards) && h.players.some((p) => p.cards)) { this.doc.hands[h.id] = h; added++; }
    }
    return added;
  }
  onTable(t) {
    if (!this.live) return;
    try {
      const added = this.scanTable(t);
      const pruned = this.prune();
      if (added || pruned) this.save();
      if (added) this.changed();
    } catch (e) { console.error('[hoof-social] scan', t?.code, e?.message || e); }
  }
  scanAll() {
    let n = 0;
    for (const t of this.store.allTables()) { try { n += this.scanTable(t); } catch (e) { console.error('[hoof-social] scan', t?.code, e?.message || e); } }
    n += this.prune();
    this.save();
    return n;
  }
  prune() {
    const cut = this.now() - FEED_KEEP_MS;
    let n = 0;
    for (const [id, h] of Object.entries(this.doc.hands)) if (!(h.at > cut)) { delete this.doc.hands[id]; n++; }
    for (const k of ['reactions', 'comments']) for (const id of Object.keys(this.doc[k])) if (!this.doc.hands[id]) { delete this.doc[k][id]; n++; }
    for (const [pid, at] of Object.entries(this.doc.lastComment)) if (!(at > this.now() - 60 * 60 * 1000)) delete this.doc.lastComment[pid];
    return n;
  }

  who(id, fallbackName) {
    const p = this.store.players[id];
    return { id, name: p?.name || fallbackName || 'Player', avatar: p ? this.avatarOf(p) : null };
  }

  reactionsView(id, meId) {
    const r = this.doc.reactions[id] || {};
    const likes = r.likes || {}; const dislikes = r.dislikes || {}; const emoji = r.emoji || {};
    // Who reacted, earliest first, so a held or hovered reaction can list them (Twitter-style). The stored shape
    // already keys each reaction by player id, so nothing stored changes and older records read the same.
    const by = (m) => Object.entries(m || {}).sort((a, b) => (Number(a[1]) || 0) - (Number(b[1]) || 0)).map(([pid]) => this.who(pid));
    return {
      likes: Object.keys(likes).length, dislikes: Object.keys(dislikes).length,
      mine: likes[meId] ? 'like' : dislikes[meId] ? 'dislike' : null,
      emoji: FEED_EMOJIS.map((e) => ({ e, count: Object.keys(emoji[e] || {}).length, mine: !!(meId && emoji[e]?.[meId]), by: by(emoji[e]) })),
      by: { like: by(likes), dislike: by(dislikes) },
    };
  }
  commentsView(id, meId, admin) {
    return (this.doc.comments[id] || []).map((c) => ({
      id: c.id, at: c.at, text: c.text, player: this.who(c.playerId, c.name), canDelete: !!meId && (c.playerId === meId || !!admin),
    }));
  }

  itemView(h, meId, admin) {
    const side = (p) => p ? { ...this.who(p.playerId, p.name), net: p.net, cards: p.cards, hand: p.hand } : null;
    return {
      id: h.id, at: h.at, pot: h.pot, hand: h.hand, endedBy: h.endedBy, board: h.board,
      table: h.visibility === 'private' ? 'Private table' : h.table,
      kind: h.tourney ? 'tourney' : h.visibility === 'private' ? 'private' : 'cash',
      tags: tagsFor(h), win: side(h.win), loss: side(h.loss),
      // True when the biggest loser lost at least the winner's whole net, so "took $X off Loser" is accurate.
      covered: !!(h.win && h.loss && -h.loss.net >= h.win.net - 0.005),
      loserCount: h.players.filter((p) => p.net < 0).length,
      shown: h.players.filter((p) => p.cards && p.playerId !== h.win?.playerId && p.playerId !== h.loss?.playerId)
        .map((p) => ({ ...this.who(p.playerId, p.name), cards: p.cards, hand: p.hand, net: p.net })),
      reactions: this.reactionsView(h.id, meId),
      comments: this.commentsView(h.id, meId, admin),
    };
  }

  /** Pick the big winner and big loser of a stored hand. */
  static sides(h) {
    const sorted = [...h.players].sort((a, b) => b.net - a.net);
    const win = sorted.find((p) => p.net > 0) || null;
    const loss = [...sorted].reverse().find((p) => p.net < 0 && p.playerId !== win?.playerId) || null;
    return { win, loss };
  }

  feed(meId, { admin = false } = {}) {
    this.ensureLive();
    const now = this.now();
    if (this.prune()) this.save();
    const items = Object.values(this.doc.hands)
      .filter((h) => now - h.at < FEED_WINDOW_MS && h.at <= now + 60 * 1000 && h.pot > FEED_MIN_POT)
      .map((h) => ({ ...h, ...HoofSocial.sides(h) }))
      .filter((h) => h.win || h.loss)
      .sort((a, b) => rankScore(b, now) - rankScore(a, now) || b.at - a.at)
      .slice(0, FEED_MAX_ITEMS)
      .map((h) => this.itemView(h, meId, admin));
    return { items, windowHours: FEED_WINDOW_MS / 3600000, minPot: FEED_MIN_POT, emojis: FEED_EMOJIS, me: meId || null, admin: !!admin, rev: this.rev, now };
  }

  ensureLive() { if (!this.live) throw new FeedError('Not found', 404); }
  handOr404(id) {
    this.ensureLive();
    const h = this.doc.hands[String(id)];
    if (!h) throw new FeedError('That hand is no longer in the feed.', 404);
    return h;
  }

  /** kind: 'like' | 'dislike'. Tapping the same one again removes it; the other one switches. */
  react(meId, id, kind) {
    if (!meId) throw new FeedError('Please sign in first', 401);
    const h = this.handOr404(id);
    if (kind !== 'like' && kind !== 'dislike') throw new FeedError('Unknown reaction');
    const r = (this.doc.reactions[h.id] ||= { likes: {}, dislikes: {}, emoji: {} });
    r.likes ||= {}; r.dislikes ||= {};
    const key = kind === 'like' ? 'likes' : 'dislikes';
    const other = kind === 'like' ? 'dislikes' : 'likes';
    if (r[key][meId]) delete r[key][meId];
    else { r[key][meId] = this.now(); delete r[other][meId]; }
    this.save(); this.changed();
    return this.reactionsView(h.id, meId);
  }
  emoji(meId, id, e) {
    if (!meId) throw new FeedError('Please sign in first', 401);
    const h = this.handOr404(id);
    if (!FEED_EMOJIS.includes(e)) throw new FeedError('Unknown emoji');
    const r = (this.doc.reactions[h.id] ||= { likes: {}, dislikes: {}, emoji: {} });
    r.emoji ||= {};
    const m = (r.emoji[e] ||= {});
    if (m[meId]) delete m[meId]; else m[meId] = this.now();
    this.save(); this.changed();
    return this.reactionsView(h.id, meId);
  }
  comment(meId, id, text) {
    if (!meId) throw new FeedError('Please sign in first', 401);
    const h = this.handOr404(id);
    if (typeof text !== 'string') throw new FeedError('Write a comment first.');
    const clean = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
    const len = [...clean].length;
    if (len < 1) throw new FeedError('Write a comment first.');
    if (len > COMMENT_MAX) throw new FeedError(`Comments can be up to ${COMMENT_MAX} characters.`);
    const now = this.now();
    const last = this.doc.lastComment[meId] || 0;
    if (now - last < COMMENT_GAP_MS) throw new FeedError('Slow down: one comment every 10 seconds.', 429);
    const c = { id: crypto.randomBytes(6).toString('hex'), playerId: meId, name: this.store.players[meId]?.name || 'Player', text: clean, at: now };
    (this.doc.comments[h.id] ||= []).push(c);
    this.doc.lastComment[meId] = now;
    this.save(); this.changed();
    return this.commentsView(h.id, meId, false);
  }
  deleteComment(meId, id, commentId, { admin = false } = {}) {
    if (!meId) throw new FeedError('Please sign in first', 401);
    const h = this.handOr404(id);
    const list = this.doc.comments[h.id] || [];
    const c = list.find((x) => x.id === commentId);
    if (!c) throw new FeedError('Comment not found', 404);
    if (c.playerId !== meId && !admin) throw new FeedError('You can only delete your own comments.', 403);
    this.doc.comments[h.id] = list.filter((x) => x.id !== commentId);
    this.save(); this.changed();
    return this.commentsView(h.id, meId, admin);
  }
}
