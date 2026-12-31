// The leaderboard's game boards: one row for every player who has played, holding every stat the server already keeps
// for that game. Read-only: nothing here moves money, writes a record or creates a session. Money figures use the same
// helpers as the Money board, so a game's net there and on its own board are the same number.
import { cents } from './accounts.js';
import { moneyFrom } from './moneyTotals.js';
import { strengthOf, compareTrainerBugs } from './barn.js';
import { NINES } from './foff.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (list) => (Array.isArray(list) ? list.length : 0);
const byType = (p, types) => types.reduce((sum, type) => sum + num(p.moneyBy?.[type]), 0);
const seatOf = (table, pid) => (table.seats || []).findIndex((s) => s && !s.bot && s.id === pid);
const rate = (wins, games) => (games ? wins / games : null);
/** Has this player touched the game at all? Numbers and words only: a flag like `partial` must never put a row on a board. */
const hasPlayed = (stats) => Object.values(stats).some((v) => typeof v === 'string' || (Number.isFinite(v) && v !== 0));

/** Every player's Hold'em ledger in one pass over the tables: net at money-backed tables, and how many of each kind. */
export function tableNets(service) {
  const out = {};
  for (const t of service.store.allTables()) {
    for (const pid of Object.keys(t.ledger || {})) {
      const l = t.ledger[pid];
      if (!l) continue;
      const i = t.seats.findIndex((s) => s && s.playerId === pid);
      const hp = t.hand?.players?.[i];
      const onTable = i >= 0 ? t.seats[i].stack + (hp?.playerId === pid ? (hp.total || 0) + (t.hand.blinds?.[i] || 0) : 0) : 0;
      const row = (out[pid] ||= { net: 0, tables: 0, practice: 0 });
      if (t.econ) { row.net += onTable + l.cashOut - l.buyIn; row.tables += 1; } else row.practice += 1;
    }
  }
  return out;
}

/** The Money board's earnings: every way of winning or losing, by source. */
export function earningsOf(p, ctx) {
  const blackjack = ctx.bj.earnings(p.id);
  const life = ctx.slots.doc.players[p.id]?.life;
  const kyleLife = ctx.kyleSlots?.doc?.players?.[p.id]?.life;
  const earnings = {
    mining: num(p.mining?.earned),
    poker: cents(num(ctx.tableNets()[p.id]?.net) + moneyFrom(p, 'poker')),
    blackjack: cents(blackjack.net + moneyFrom(p, 'blackjack')),
    slots: cents((num(life?.won) - num(life?.wagered)) + (num(kyleLife?.won) - num(kyleLife?.wagered))),
    investing: num(p.invest?.realized),
    bugs: moneyFrom(p, 'bugs'),
    games: moneyFrom(p, 'games'),
    gifts: moneyFrom(p, 'gifts'),
  };
  earnings.total = cents(Object.values(earnings).reduce((sum, value) => sum + value, 0));
  return { earnings, blackjackPartial: blackjack.partial };
}

// ------------------------------------------------------------------ the games

function poker(p, ctx) {
  const tables = ctx.tableNets()[p.id] || { net: 0, tables: 0, practice: 0 };
  const st = p.stats || {}, handsPlayed = num(st.handsPlayed), handsWon = num(st.handsWon);
  return {
    net: cents(tables.net + moneyFrom(p, 'poker')), tables: tables.tables, practice: tables.practice,
    handsPlayed, handsWon, winRate: rate(handsWon, handsPlayed),
    biggestPot: num(st.biggestPot), chipsWon: num(st.chipsWon), guntrad: num(p.moneyBy?.guntrad), cups: ctx.tourney.champs.total(p.id),
  };
}

function blackjack(p, ctx) {
  const { bj } = ctx, e = bj.earnings(p.id);
  const t = { tables: 0, rounds: 0, wagered: 0, won: 0, lost: 0, bj: 0, biggest: 0 };
  const add = (s) => { for (const k of Object.keys(t)) t[k] = k === 'biggest' ? Math.max(t.biggest, cents(num(s?.[k]))) : cents(t[k] + num(s?.[k])); };
  if (bj.doc.seatTotals[p.id]) add(bj.doc.seatTotals[p.id]);
  for (const table of Object.values(bj.doc.tables)) for (const s of table.seats || []) if (s && !s.bot && s.id === p.id) { t.tables += 1; add(s.stats); }
  // `partial`: older tables reused seats without a ledger, so only their surviving cash-outs are in the net
  return { net: cents(e.net + moneyFrom(p, 'blackjack')), tips: moneyFrom(p, 'blackjack'), partial: e.partial, ...t };
}

function slots(p, ctx) {
  const life = ctx.slots.doc.players[p.id]?.life || {};
  const kyle = ctx.kyleSlots?.doc?.players?.[p.id]?.life || {};
  const wagered = cents(num(life.wagered) + num(kyle.wagered));
  const won = cents(num(life.won) + num(kyle.won));
  return { net: cents(won - wagered), spins: num(life.spins) + num(kyle.spins), wagered, won, biggest: cents(Math.max(num(life.biggest), num(kyle.biggest))) };
}

function scum(p, ctx) {
  const t = { tables: 0, rounds: 0, king: 0, scum: 0, skips: 0, skipped: 0 };
  for (const table of Object.values(ctx.scum.doc.tables)) {
    const i = seatOf(table, p.id);
    if (i < 0) continue;
    t.tables += 1;
    for (const k of ['rounds', 'king', 'scum', 'skips', 'skipped']) t[k] += num(table.seats[i].stats?.[k]);
  }
  return { net: num(p.moneyBy?.scum), ...t };
}

function elhalo(p, ctx) {
  const rec = ctx.elhalo?.bestRecordOf(p.id) || { wave: 0, byDiff: { normal: 0, heroico: 0 } };
  return { wave: rec.wave, normal: rec.byDiff.normal, heroic: rec.byDiff.heroico, today: ctx.elhalo?.todayWavesOf(p.id).length || 0, cash: num(p.moneyBy?.elhalo) };
}

function bichos(p, ctx) {
  const t = { matches: 0, wins: 0 };
  for (const table of Object.values(ctx.bichos.doc.tables)) {
    if (table.mode === 'tutorial' || table.status !== 'over') continue;
    const i = seatOf(table, p.id);
    if (i < 0) continue;
    t.matches += 1;
    if (table.result?.winner === i) t.wins += 1;
  }
  const bonus = ctx.bichos.doc.bonus[p.id] || {};
  return {
    ...t, winRate: rate(t.wins, t.matches),
    tutorial: bonus.tutorial ? (bonus.tutorial.skipped ? 'skipped' : 'done') : null, firstWin: bonus.firstWin ? 1 : 0,
    cash: byType(p, ['bichos_tutorial', 'bichos_first_win']),
  };
}

function colonia(p, ctx) {
  const t = { games: 0, wins: 0 };
  for (const table of Object.values(ctx.colonia.doc.tables)) {
    if (table.status !== 'over') continue;
    const i = seatOf(table, p.id);
    if (i < 0) continue;
    t.games += 1;
    if (table.result?.winner === i) t.wins += 1;
  }
  return { ...t, winRate: rate(t.wins, t.games), cash: num(p.moneyBy?.colonia_win) };
}

function throwdown(p, ctx) {
  const r = ctx.throwdown.doc.records[p.id], w = num(r?.w), l = num(r?.l);
  return { matches: w + l, wins: w, losses: l, winRate: rate(w, w + l), kos: num(r?.kos), falls: num(r?.falls), best: r?.best ?? null }; // best: fastest win, seconds
}

function party(p, ctx) {
  const t = { games: 0, wins: 0, podiums: 0, mgWins: 0, buckles: 0, peak: 0, events: 0, reds: 0, blues: 0, moved: 0, bought: 0 };
  for (const table of Object.values(ctx.party.doc.tables)) {
    const i = seatOf(table, p.id);
    if (i < 0) continue;
    const standing = table.status === 'done' ? table.g?.result?.standings?.find((s) => s.seat === i) : null;
    if (standing) { t.games += 1; if (standing.place === 1) t.wins += 1; if (standing.place <= 3) t.podiums += 1; t.buckles += num(standing.buckles); }
    const st = table.g?.players?.[i]?.stats;
    t.mgWins += num(st?.mgWins); t.peak = Math.max(t.peak, num(st?.peak));
    for (const k of ['events', 'reds', 'blues', 'moved', 'bought']) t[k] += num(st?.[k]);
  }
  return { ...t, winRate: rate(t.wins, t.games), net: byType(p, ['party-buyin', 'party-bet', 'party-win', 'party-bet-win', 'party-refund']) };
}

function foff(p, ctx) {
  const best = ctx.foff.doc.best[p.id] || {};
  let low = null, course = null;
  for (const [id, row] of Object.entries(best)) {
    if (Number.isFinite(row?.strokes) && (low === null || row.strokes < low)) { low = row.strokes; course = NINES.find((n) => n.id === Number(id))?.course || null; }
  }
  return { nines: Object.keys(best).length, best: low, course, aces: ctx.foffAces()[p.id] || 0, quests: Object.keys(ctx.foff.doc.quests[p.id] || {}).length, medal: ctx.foff.doc.by[p.id] ? 1 : 0, cash: num(p.moneyBy?.foff) };
}

function risk(p) {
  const t = { bets: 0, won: 0, lost: 0, open: 0, void: 0, staked: 0, returned: 0 };
  for (const b of Object.values(p.conquest?.bets || {})) {
    t.bets += 1;
    if (b.state === 'won') { t.won += 1; t.returned = cents(t.returned + num(b.terms?.grossCents) / 100); }
    else if (b.state === 'lost') t.lost += 1;
    else if (b.state === 'void' || b.state === 'rejected') t.void += 1;
    else t.open += 1;
    if (b.state !== 'void' && b.state !== 'rejected') t.staked = cents(t.staked + num(b.terms?.stakeCents) / 100);
  }
  return { ...t, net: byType(p, ['risk_stake', 'risk_win', 'risk_refund']) };
}

function mines(p, ctx) {
  const m = p.mining || {}, shifts = num(m.shifts), earned = num(m.earned);
  const row = ctx.npcs.doc.by[p.id] || {}, oldTimers = Object.values(row.npc || {});
  const typing = ctx.typing()[p.id] || { wpm: 0, passes: 0 };
  const home = ctx.valley?.world?.doc?.profiles?.[p.id] || {};
  return {
    shifts, earned, best: num(m.best), jackpots: num(m.jackpots), avg: shifts ? cents(earned / shifts) : 0,
    ms: num(m.totalMs), timed: num(m.timedShifts), training: num(m.training?.trips),
    pvp: num(p.moneyBy?.pvp), smokes: num(row.smokes),
    knockdowns: oldTimers.reduce((sum, n) => sum + num(n?.knockdowns), 0), talks: oldTimers.reduce((sum, n) => sum + num(n?.talks), 0),
    wpm: typing.wpm, passes: typing.passes,
    book: count(home.book), tagged: count(home.tagged), samples: count(home.samples), reports: count(home.reports), cards: count(home.cards), areas: count(home.areas),
  };
}

/** Each board's stats and the order it opens in (the client re-sorts by any column). */
const BOARDS = {
  poker: { stats: poker, sort: (a, b) => b.net - a.net || b.handsWon - a.handsWon },
  blackjack: { stats: blackjack, sort: (a, b) => b.net - a.net || b.rounds - a.rounds },
  slots: { stats: slots, sort: (a, b) => b.net - a.net || b.spins - a.spins },
  scum: { stats: scum, sort: (a, b) => b.net - a.net || b.king - a.king },
  elhalo: { stats: elhalo, sort: (a, b) => b.wave - a.wave || b.heroic - a.heroic },
  bichos: { stats: bichos, sort: (a, b) => b.wins - a.wins || b.matches - a.matches },
  colonia: { stats: colonia, sort: (a, b) => b.wins - a.wins || b.games - a.games },
  throwdown: { stats: throwdown, sort: (a, b) => b.wins - a.wins || b.kos - a.kos },
  party: { stats: party, sort: (a, b) => b.wins - a.wins || b.net - a.net },
  foff: { stats: foff, sort: (a, b) => (a.best ?? 999) - (b.best ?? 999) || b.nines - a.nines },
  risk: { stats: risk, sort: (a, b) => b.net - a.net || b.won - a.won },
  mines: { stats: mines, sort: (a, b) => b.earned - a.earned || b.shifts - a.shifts },
};
export const GAME_IDS = Object.keys(BOARDS);

/**
 * One game's board: a row for every eligible player who has played it (never played: no row), and whatever the game
 * has to show above the table. `ctx` is built per request by the app (server/app.js).
 */
export function gameBoard(game, ctx, meId = null) {
  const board = BOARDS[game];
  if (!board) return null;
  const rows = [];
  for (const p of Object.values(ctx.service.store.players)) {
    if (!ctx.eligible(p)) continue;
    const stats = board.stats(p, ctx);
    if (!hasPlayed(stats)) continue;
    rows.push({ id: p.id, name: p.name, picture: p.google?.picture || null, avatar: ctx.avatars.info(p), cups: ctx.tourney.champs.total(p.id), stats });
  }
  rows.sort((a, b) => board.sort(a.stats, b.stats) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { game, me: meId, rows: rows.slice(0, 200), status: statusOf(game, rows, ctx, meId) };
}

function statusOf(game, rows, ctx, meId) {
  if (game === 'poker') {
    const d = ctx.pokerBoard.doc;
    const who = (id) => { const r = id && rows.find((x) => x.id === id); return r ? { id: r.id, name: r.name, avatar: r.avatar, net: r.stats.net, handsWon: r.stats.handsWon } : null; };
    return { holder: who(d.holder), since: d.since || null, second: who(d.second), secondSince: d.secondSince || null, last: who(d.last), lastSince: d.lastSince || null, ...(ctx.service?.watchStipends?.info() ? { stipends: ctx.service.watchStipends.info() } : {}) };
  }
  if (game === 'elhalo') return { leaders: ctx.elhalo ? ctx.elhalo.leaderboard(rows, 3) : [] };
  if (game === 'foff') {
    return { courses: ctx.foff.board(meId).courses.map(({ matchId, course, nine, record }) => ({ matchId, course, nine, record: record ? { id: record.id, name: record.name, avatar: record.avatar, strokes: record.strokes, at: record.at } : null })) };
  }
  return null;
}

// ------------------------------------------------------------------ the bug side

/** Everything the Barn knows about one player's bugs. XP stays private: it is never copied out of strengthOf. */
export function bugStats(p, ctx) {
  const { barn, circuit } = ctx, fights = barn.battleLog.statsOf(p.id);
  const pens = [...(barn.bugs(p.id) || []), ...(barn.farmBugs(p.id) || [])];
  const living = pens.filter((pen) => pen?.stage === 'creature' && !pen.diedAt);
  let best = null;
  for (const pen of barn.bugs(p.id) || []) { const s = strengthOf(pen); if (s && (!best || compareTrainerBugs(best, s) > 0)) best = s; }
  const me = circuit.doc.players[p.id] || {};
  return {
    total: fights.total, by: fights.by,
    level: best?.level || 0, bug: best ? { name: best.name, speciesName: best.speciesName, record: best.record } : null,
    bugs: living.length, eggs: pens.filter((pen) => pen?.stage === 'egg').length, graves: count(barn.doc.graves[p.id]), dex: Object.keys(barn.doc.dex[p.id] || {}).length,
    gym: pens.reduce((sum, pen) => sum + num(pen?.gym?.sessions), 0),
    trades: (barn.doc.trades || []).filter((t) => t.status !== 'open' && (t.from === p.id || t.to === p.id)).length,
    stops: Object.keys(me.done || {}).length, ribbons: Object.keys(me.ribbons || {}).length, cards: Object.keys(me.cards || {}).length,
    champion: circuit.doc.champion?.pid === p.id,
    net: moneyFrom(p, 'bugs'), bouts: byType(p, ['barn-win', 'barn-stake', 'barn-refund']), bounties: num(p.moneyBy?.['barn-bounty']),
    tradeNet: num(p.moneyBy?.['barn-trade']), circuitNet: num(p.moneyBy?.circuit), pvpNet: num(p.moneyBy?.pvp),
  };
}

export const hasBugActivity = (stats) => stats.total.n > 0 || stats.bugs > 0 || stats.eggs > 0 || stats.graves > 0 || stats.dex > 0
  || stats.gym > 0 || stats.trades > 0 || stats.stops > 0 || stats.ribbons > 0 || stats.cards > 0 || stats.champion || stats.net !== 0;
