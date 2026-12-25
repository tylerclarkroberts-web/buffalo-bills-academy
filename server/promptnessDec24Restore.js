// One-time restore, Dec 25 2026: the Dec 24 midnight settlement ran on the old code, which counted missed
// GFR Party turns against the Promptness streak. Tyler approved restoring the three players whose only
// Dec 24 misses were non-poker (Party KC2L7), exactly as the poker-only settlement would have recorded them:
//   Tyler    -> streak 6, 1 Promptness Wheel spin
//   Geoffrey -> streak 2, $20
//   KornHog  -> streak 1, $10
// Cash goes through accounts.change (same type/note/tag as #payCashOnce), so the ledger and txns match a
// normal settlement. migrations.json marks it done; every step is also guarded by the Dec 24 payout/spin
// rows and the [promptness:2026-12-24] txn tag, so a crash or restart can never double-pay or double-spin.
// No other player is touched.
import { cents } from './accounts.js';
import { PROMPTNESS_DOC, PROMPTNESS_TYPE, isPokerMissedTurn } from './promptness-bonus.js';

export const DEC24_RESTORE_ID = 'promptness-dec24-party-restore-v1';
export const DEC24_RESTORE_DAY = '2026-12-24';
export const DEC24_RESTORE_PREV_DAY = '2026-12-23';
export const DEC24_RESTORES = Object.freeze([
  { name: 'Tyler', playerId: 'e46409fa-9698-4546-a5e9-987eb90defcf', streak: 6, kind: 'wheel', amount: 0 },
  { name: 'Geoffrey', playerId: '3fa8f8da-4043-49ad-a554-12c773a9862d', streak: 2, kind: 'cash', amount: 20 },
  { name: 'KornHog', playerId: '1ad2daf1-ce7b-4e9d-a374-45f595f4dd6b', streak: 1, kind: 'cash', amount: 10 },
]);

const money = (n) => '$' + (Math.round(Number(n) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const RULE_LINE = '6+ active poker games and no missed poker turns keeps your streak alive.';
const payoutTag = (day) => '[promptness:' + day + ']';
const hasTxnWithTag = (player, tag) => (player?.txns || []).some((x) => x && x.type === PROMPTNESS_TYPE && String(x.note || '').includes(tag));

function ensureRec(doc, playerId) {
  const existing = doc.players[playerId];
  if (existing) { existing.history ||= []; return existing; }
  const rec = { streak: 0, lastQualifiedDay: null, lastPaidDay: null, lastPaidAmount: 0, totalEarned: 0, bestStreak: 0, spinsEarned: 0, spinsUsed: 0, history: [] };
  doc.players[playerId] = rec;
  return rec;
}

/** Same notice shape and text as PromptnessBonus.#recordSettlementNotices. */
function settlementNotice(doc, playerId, day, kind, streak, amount, now) {
  const unclaimed = Object.values(doc.spins || {}).filter((s) => s && s.playerId === playerId && !s.spunAt).length;
  const title = kind === 'wheel'
    ? '🎡 Promptness Wheel spin unlocked! (Day ' + streak + ' streak)'
    : '💰 ' + money(amount) + ' promptness bonus — Day ' + streak + ' streak';
  const progress = kind === 'wheel' || streak >= 5
    ? 'Wheel Spins Unlocked · ' + streak + 'd streak' + (unclaimed > 1 ? ' · ' + unclaimed + ' spins waiting' : '')
    : streak + ' of 5 days to Wheel Spins';
  const body = (kind === 'wheel' ? 'Your spin is ready — open the Promptness Wheel to spin it. ' : '') + progress + '. ' + RULE_LINE;
  doc.notices[playerId] = { id: day + ':' + kind, day, kind, streak, amount: amount || 0, title, body, progress, at: now, dismissed: false };
}

/** Safe to call on every boot, after the PromptnessBonus is constructed. */
export function migrateDec24PromptnessRestore({ store, accounts, promptness, now = () => Date.now(), targets = DEC24_RESTORES } = {}) {
  const mig = store.loadDoc('migrations', { done: {} }); mig.done ||= {};
  if (mig.done[DEC24_RESTORE_ID]) return { skipped: 'done' };
  if (!promptness?.doc || !accounts) return { skipped: 'no promptness' };
  const doc = promptness.doc;
  const day = DEC24_RESTORE_DAY;
  if (!doc.lastSettledDay || doc.lastSettledDay < day) return { skipped: 'dec 24 not settled yet' };
  if (!targets.some((t) => store.players?.[t.playerId])) return { skipped: 'no players' }; // another server's data: nothing marked

  const at = now();
  const results = [];
  for (const t of targets) {
    const p = store.players?.[t.playerId];
    if (!p) { results.push({ playerId: t.playerId, skipped: 'missing' }); continue; }
    const key = day + ':' + t.playerId;
    const misses = doc.dailyMissed?.[day]?.[t.playerId];
    const list = Array.isArray(misses) ? misses : misses ? [misses] : [];
    // Only restore the case this is for: the reset came from non-poker misses alone.
    if (!list.length || list.some(isPokerMissedTurn)) { results.push({ playerId: t.playerId, skipped: 'not a non-poker-only miss' }); continue; }
    const rec = ensureRec(doc, t.playerId);
    if (rec.lastQualifiedDay === day) { results.push({ playerId: t.playerId, skipped: 'already qualified Dec 24' }); continue; }
    // A paid Dec 24 payout, a Dec 24 spin, or the Dec 24 txn tag means the reward already landed.
    // An unpaid payout row can only be this migration interrupted mid-credit; finish it without paying twice.
    const payoutRow = doc.payouts?.[key];
    const txnDone = hasTxnWithTag(p, payoutTag(day));
    // Normal settlement sets lastQualifiedDay before paying, so a Dec 24 reward with lastQualifiedDay !== Dec 24
    // can only be this migration interrupted before it saved the streak: finish the streak, never pay again.
    const spinRow = doc.spins?.[key];

    const before = { streak: rec.streak || 0, lastQualifiedDay: rec.lastQualifiedDay || null };
    rec.streak = t.streak;
    rec.lastQualifiedDay = day;
    rec.bestStreak = Math.max(rec.bestStreak || 0, t.streak);

    if (t.kind === 'wheel') {
      if (!spinRow) {
        doc.spins[key] = { id: key, day, playerId: t.playerId, streak: t.streak, grantedAt: at, spunAt: null, prize: null };
        rec.spinsEarned = (rec.spinsEarned || 0) + 1;
      }
      settlementNotice(doc, t.playerId, day, 'wheel', t.streak, 0, at);
      promptness.save();
    } else {
      // Same order as #payCashOnce: pending payout row first, then the credit, then mark paid.
      if (!payoutRow) {
        doc.payouts[key] = { day, playerId: t.playerId, streak: t.streak, amount: t.amount, paid: false, at };
        promptness.save();
      }
      if (!txnDone) accounts.change(p, t.amount, PROMPTNESS_TYPE, 'Promptness bonus: day ' + t.streak + ' streak ' + payoutTag(day));
      doc.payouts[key].paid = true;
      if (rec.lastPaidDay !== day) {
        rec.lastPaidDay = day;
        rec.lastPaidAmount = t.amount;
        rec.totalEarned = cents((rec.totalEarned || 0) + t.amount);
      }
      settlementNotice(doc, t.playerId, day, 'cash', t.streak, t.amount, at);
      promptness.save();
    }
    results.push({ playerId: t.playerId, name: t.name, before, streak: t.streak, kind: t.kind, amount: t.amount });
  }
  mig.done[DEC24_RESTORE_ID] = { at, day, results };
  store.saveDoc('migrations', mig);
  return { restored: results.filter((r) => !r.skipped), results };
}
