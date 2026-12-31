// The only Slack post: a Hold'em showdown won by a rare hand (the Rare Hand leaderboard's definition) with a
// contested pot of $3,000 or more. Read-only toward the game; never sends cards or private invite links.
import { tierOf } from './rareHands.js';
import { fmt, cents } from './accounts.js';

export const SLACK_RARE_HAND_MIN_POT = 3000;
export const SLACK_RARE_HAND_KIND = 'poker-rare-hand';

/**
 * Winning rare hands in one finished hand. Like the Rare Hand leaderboard, the pot is the whole contested pot
 * (or pots) that the winner took, on a split as well. Uncalled bets and pots another player won are left out.
 */
export function qualifyingSlackHand(hand) {
  if (!hand || !Array.isArray(hand.winners) || !Array.isArray(hand.pots)) return [];
  const out = [];
  for (const w of hand.winners) {
    if (!w || !tierOf(w.hand)) continue;
    let pot = 0, split = false;
    for (const p of hand.pots) {
      if (!p || p.uncalled || !Array.isArray(p.winners) || !p.winners.includes(w.seat)) continue;
      const amount = Number(p.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      pot += amount;
      if (p.winners.length > 1) split = true;
    }
    pot = cents(pot);
    if (pot >= SLACK_RARE_HAND_MIN_POT) out.push({ name: w.name, hand: w.hand, pot, split });
  }
  return out;
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class SlackRareHands {
  constructor({ store, client, channel, publicUrl = 'https://buffalobillsacademy.com', hasBots = (t) => !!t?.bots, log = console }) {
    this.store = store; this.client = client; this.channel = String(channel || '').trim();
    this.publicUrl = String(publicUrl).replace(/\/+$/, ''); this.hasBots = hasBots; this.log = log;
    this.seen = new Map(); this.pending = new Set();
    // Hands that ended before this server started are never announced.
    if (this.client?.enabled) for (const t of store.allTables()) this.seen.set(this.key(t), t.lastHand?.number ?? null);
  }
  key(t) { return t.id || t.code; }

  /** After every table change. Never throws, never awaits Slack. */
  onTable(t) {
    try {
      if (!this.client?.enabled || !t) return;
      const h = t.lastHand;
      if (!h || !Number.isInteger(h.number)) return;
      const key = this.key(t);
      const prev = this.seen.get(key);
      if (prev != null && h.number <= prev) return;
      this.seen.set(key, h.number);
      if (this.hasBots(t)) return;
      const wins = qualifyingSlackHand(h);
      if (!wins.length) return;
      const table = esc(t.name || 'Poker table');
      const messages = wins.map((w) =>
        '🃏 *' + esc(w.name) + '* ' + (w.split ? 'split' : 'won') + ' the *$' + fmt(w.pot) + '* pot with *' + esc(w.hand) + '* at *' + table + '*, hand #' + h.number + '.');
      let text = messages.join('\n');
      if (t.visibility === 'public' && t.code) text += ' <' + this.publicUrl + '/t/' + encodeURIComponent(t.code) + '|Open the table>';
      // The sender rechecks the allowlist and the threshold before posting.
      const result = {
        winners: h.winners.map((w) => ({ seat: w.seat, hand: w.hand })),
        pots: h.pots.map((p) => ({ amount: p.amount, winners: [...(p.winners || [])], uncalled: !!p.uncalled })),
      };
      const job = Promise.resolve(this.client.postChannel(this.channel, { text }, { kind: SLACK_RARE_HAND_KIND, poker: result }))
        .then((r) => { if (!r?.ok) this.log.warn?.('[slack] rare hand failed: ' + String(r?.error || 'unknown').slice(0, 80)); })
        .catch((e) => this.log.warn?.('[slack] rare hand failed: ' + String(e?.message || 'error').slice(0, 80)))
        .finally(() => this.pending.delete(job));
      this.pending.add(job);
    } catch (e) { this.log.warn?.('[slack] rare hand failed: ' + String(e?.message || 'error').slice(0, 80)); }
  }
  async idle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }
}
