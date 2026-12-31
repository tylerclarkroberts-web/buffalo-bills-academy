// Lifetime money by ledger type, kept on each player as p.moneyBy so the leaderboard can count every way to win or
// lose money without rereading the ledger. Filled once from the admin ledger (plus each player's own recent txns),
// then kept up by Accounts.log.
const cents = (x) => Math.round(x * 100) / 100; // same as accounts.js, which imports this file

/** Ledger types counted on the money board beyond the five original sources. Spending (shop, gym, healing) is not. */
export const SOURCE_TYPES = {
  poker: ['guntrad'],              // fights with Guntrad at a poker table, paid outside the pot
  blackjack: ['bj-tip'],           // tips to and from the house
  bugs: ['barn-win', 'barn-stake', 'barn-refund', 'barn-bounty', 'barn-trade', 'pvp', 'circuit'],
  games: ['elhalo', 'colonia_win', 'bichos_tutorial', 'bichos_first_win', 'scum', 'foff',
    'party-buyin', 'party-bet', 'party-win', 'party-bet-win', 'party-refund', 'risk_stake', 'risk_win', 'risk_refund', 'monorail-invest', 'monorail-payout', 'monorail-rugpull'],
  gifts: ['fawn', 'install-bonus', 'promptness-bonus', 'watch-stipend', 'watch-weekly'],
};

export function addMoney(p, type, amount) {
  if (!type || !Number.isFinite(amount) || !amount) return;
  // a fresh object: Accounts.log often runs on a draft that shares the original's fields
  p.moneyBy = { ...(p.moneyBy || {}), [type]: cents((p.moneyBy?.[type] || 0) + amount) };
}

export const moneyFrom = (p, source) => cents((SOURCE_TYPES[source] || []).reduce((sum, type) => sum + (p.moneyBy?.[type] || 0), 0));

/** One-time: rebuild every player's totals from the ledger and their surviving txns. */
export function backfillMoneyTotals(store, ledgerRows) {
  const doc = store.loadDoc('moneyTotals', { since: null });
  if (doc.since) return false;
  const rows = new Map();
  for (const r of ledgerRows) if (r?.p) rows.set(`${r.p}|${r.t}|${r.type}|${r.amt}|${r.bal}|${r.note}`, { p: r.p, type: r.type, amt: r.amt });
  for (const p of Object.values(store.players)) {
    for (const x of p.txns || []) rows.set(`${p.id}|${x.t}|${x.type}|${x.amount}|${x.balance}|${x.note}`, { p: p.id, type: x.type, amt: x.amount });
  }
  const totals = {};
  for (const { p, type, amt } of rows.values()) {
    if (!store.players[p] || !Number.isFinite(amt) || !type) continue;
    const t = (totals[p] ||= {});
    t[type] = cents((t[type] || 0) + amt);
  }
  for (const p of Object.values(store.players)) p.moneyBy = totals[p.id] || {};
  store.savePlayers();
  doc.since = Date.now();
  store.saveDoc('moneyTotals', doc);
  return true;
}
