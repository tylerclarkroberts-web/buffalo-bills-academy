// Poker Status Bar, Level-Up Progression & Server-Authoritative Las Vegas Plinko.
// Progress ONLY increases from real-money Hold'em poker hand winnings (net profit won from pots).
// Non-poker sources (slots, mines, barn, blackjack, scum, gifts, buy-in refunds, bot practice tables)
// never increment this bar.

import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { BUG_BY_ID } from './engine/bugs.js';
import { ALL_COOL_SNAIL_IDS, PLINKO_SNAIL_IDS } from './engine/bug-types.js';
import { ITEM } from './catalog/index.js';

export const PLINKO_ROWS = 8; // 8 rows of 50/50 peg bounces -> 9 symmetrical slots (0..8)
export const MAX_HISTORY = 30;
export const MAX_HAND_STATUS_PROGRESS = 5_000;
export const MAX_DAILY_STATUS_PROGRESS = 25_000;
export const DAILY_DRAWDOWN_FLOOR = 1_000;

const denverDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(ms);

export const TIER_TITLES = [
  'Fresh Fish',         // Level 1
  'Felt Grinder',       // Level 2
  'River Shark',        // Level 3
  'Saloon High-Roller', // Level 4
  'Vegas Pit Boss',     // Level 5
  "Guntrad's Equal",    // Level 6
  'Academy Legend',     // Level 7+
];

export function tierTitleFor(level) {
  const idx = Math.max(0, Math.min(TIER_TITLES.length - 1, (level || 1) - 1));
  return TIER_TITLES[idx];
}

/** Poker winnings required to advance from `level` to `level + 1`. */
export function levelRequirement(level) {
  const lv = Math.max(1, Math.floor(level || 1));
  if (lv === 1) return 10000;
  if (lv === 2) return 15000;
  if (lv === 3) return 22500;
  if (lv === 4) return 32500;
  let req = 32500;
  for (let i = 4; i < lv; i++) req = Math.round((req * 1.45) / 2500) * 2500;
  return req;
}

/** Guaranteed lump-sum cash prize for reaching `newLevel` (completing `newLevel - 1`). */
export function lumpSumForLevel(newLevel) {
  const fromLevel = Math.max(1, Math.floor((newLevel || 2) - 1));
  return Math.round(levelRequirement(fromLevel) * 0.30);
}

/** Threshold for firing the big-hand burning-up animation on the status bar. */
export function bigWinThreshold(level) {
  return Math.max(500, Math.round(levelRequirement(level) * 0.05));
}

// Binomial coefficients C(8, k) for k = 0..8 (sum = 256)
export const BINOMIAL_8 = Object.freeze([1, 8, 28, 56, 70, 56, 28, 8, 1]);
export const BINOMIAL_8_TOTAL = 256;

// Base Level 2 Plinko slots (lumpSum = $3,000).
// Exact mathematical cash EV:
// (2*10000 + 16*6500 + 56*4250 + 112*2500 + 70*1800) / 256 = 768000 / 256 = $3,000.00 EXACTLY!
const BASE_SLOTS = [
  { index: 0, baseCash: 10000, kind: 'jackpot', short: '$10K',  badge: 'JACKPOT',  emoji: '💎', bonusKind: null },
  { index: 1, baseCash: 6500,  kind: 'pickaxe', short: 'PICK',  badge: 'PICKAXE',  emoji: '⛏️', bonusKind: 'pickaxe' },
  { index: 2, baseCash: 4250,  kind: 'snail',   short: 'SNAIL', badge: 'SNAIL ★',  emoji: '🐌', bonusKind: 'snail' },
  { index: 3, baseCash: 2500,  kind: 'gear',    short: 'GEAR',  badge: 'BUG GEAR', emoji: '🛡️', bonusKind: 'gear' },
  { index: 4, baseCash: 1800,  kind: 'tobacco', short: 'SMOKE', badge: 'TOBACCO',  emoji: '🚬', bonusKind: 'tobacco' },
  { index: 5, baseCash: 2500,  kind: 'gear',    short: 'GEAR',  badge: 'BUG GEAR', emoji: '⚔️', bonusKind: 'gear' },
  { index: 6, baseCash: 4250,  kind: 'snail',   short: 'SNAIL', badge: 'SNAIL ★',  emoji: '🐌', bonusKind: 'snail' },
  { index: 7, baseCash: 6500,  kind: 'pickaxe', short: 'PICK',  badge: 'PICKAXE',  emoji: '⛏️', bonusKind: 'pickaxe' },
  { index: 8, baseCash: 10000, kind: 'jackpot', short: '$10K',  badge: 'JACKPOT',  emoji: '💎', bonusKind: null },
];

export const PICKAXE_ITEM_ID = 'mine-poker-pickaxe';

export const BUG_GEAR_POOL = Object.freeze([
  'gear-armor',
  'gear-mandibles',
  'gear-shield',
  'gear-helmet',
  'gear-boots',
  'gear-claws',
  'toy-disco',
  'toy-castle',
]);

export const TOBACCO_POOL = Object.freeze([
  'tob-meerschaum',
  'tob-churchwarden',
  'tob-cigar',
  'tob-briar',
  'tob-corncob',
  'tob-cigarillo',
  'tob-cheroot',
  'tob-filtered',
]);

function formatShortCash(n) {
  if (n >= 10000) return `$${+(n / 1000).toFixed(1)}K`.replace('.0K', 'K');
  if (n >= 1000) return `$${+(n / 1000).toFixed(2)}K`.replace(/\.00K$/, 'K').replace(/(\.\d)0K$/, '$1K');
  return `$${n}`;
}

/** Symmetrical 9-slot Plinko board scaled to `newLevel`. Exact cash EV matches lumpSumForLevel(newLevel). */
export function plinkoBoardForLevel(newLevel) {
  const lumpSum = lumpSumForLevel(newLevel);
  const scale = lumpSum / 3000;
  return BASE_SLOTS.map((s, idx) => {
    const cash = Math.round(s.baseCash * scale);
    const prob = BINOMIAL_8[idx] / BINOMIAL_8_TOTAL;
    return {
      index: idx,
      cash,
      cashShort: formatShortCash(cash),
      kind: s.kind,
      short: s.kind === 'jackpot' ? formatShortCash(cash) : s.short,
      badge: s.badge,
      emoji: s.emoji,
      bonusKind: s.bonusKind,
      prob,
      oddsPct: +(prob * 100).toFixed(2),
    };
  });
}

/** Exact mathematical expected cash value of the Plinko board for `newLevel`. */
export function plinkoExpectedCash(newLevel) {
  const board = plinkoBoardForLevel(newLevel);
  return board.reduce((sum, slot, i) => sum + (BINOMIAL_8[i] / BINOMIAL_8_TOTAL) * slot.cash, 0);
}

export class PokerStatus {
  constructor({ store, accounts, shop = null, barn = null, now = () => Date.now(), randInt = (n) => crypto.randomInt(n) }) {
    this.store = store;
    this.accounts = accounts;
    this.shop = shop;
    this.barn = barn;
    this.now = now;
    this.randInt = randInt;
    this.claiming = new Set();
    this.doc = this.store.loadDoc('poker-status', { version: 1, players: {}, pairs: {} });
    this.doc.players ||= {};
    this.doc.pairs ||= {};
  }

  save() {
    this.store.saveDoc('poker-status', this.doc);
  }

  ensure(playerId) {
    let rec = this.doc.players[playerId];
    if (!rec) {
      rec = {
        level: 1,
        progress: 0,
        lifetimePokerWon: 0,
        handsCounted: 0,
        pendingRewards: [],
        lastWin: null,
        history: [],
      };
      this.doc.players[playerId] = rec;
    }
    rec.level = Math.max(1, Math.floor(rec.level || 1));
    rec.progress = Math.max(0, Number(rec.progress) || 0);
    rec.lifetimePokerWon = Math.max(0, Number(rec.lifetimePokerWon) || 0);
    rec.handsCounted = Math.max(0, Math.floor(rec.handsCounted || 0));
    rec.pendingRewards ||= [];
    rec.history ||= [];
    return rec;
  }

  /**
   * Record real-money Hold'em poker hand winnings ONLY.
   * `netAmount` must be the player's net profit won on the hand (payout minus their own contribution).
   */
  recordPokerWin(playerId, netAmount, meta = {}) {
    const amt = Math.round(Number(netAmount) || 0);
    if (!playerId || !Number.isFinite(amt) || amt <= 0) return null;
    const rec = this.ensure(playerId);
    const now = this.now();
    const startLevel = rec.level;
    const bigThreshold = bigWinThreshold(startLevel);

    rec.progress += amt;
    rec.lifetimePokerWon += amt;
    rec.handsCounted += 1;

    const newRewards = [];
    while (rec.progress >= levelRequirement(rec.level)) {
      const req = levelRequirement(rec.level);
      rec.progress -= req;
      rec.level += 1;
      const reward = {
        id: crypto.randomUUID(),
        level: rec.level,
        lumpSum: lumpSumForLevel(rec.level),
        earnedAt: now,
      };
      rec.pendingRewards.push(reward);
      newRewards.push(reward);
    }

    const winId = `${meta.tableCode || 'pk'}:${meta.handNumber || rec.handsCounted}:${now}`;
    rec.lastWin = {
      id: winId,
      amount: amt,
      pot: Math.max(amt, Math.round(Number(meta.pot) || amt)),
      tableCode: meta.tableCode || null,
      handNumber: meta.handNumber || null,
      at: now,
      big: amt >= bigThreshold || newRewards.length > 0,
      leveledUp: newRewards.length > 0,
      newLevel: rec.level,
    };

    this.save();
    return {
      level: rec.level,
      progress: rec.progress,
      target: levelRequirement(rec.level),
      newRewards,
      lastWin: rec.lastWin,
    };
  }

  /**
   * Anti-collusion hand settlement for Hold'em tables (`PokerService.recordHands`).
   * Credits Poker Status ONLY for net new high-water profit both globally and against the losing
   * opponents in the hand, so heads-up or ring chip ping-pong cannot mint level-up cash/items.
   */
  recordHandOutcome({ tableCode = null, tableName = null, handNumber = null, pot = 0, deltas = {} } = {}) {
    const entries = Object.entries(deltas || {})
      .map(([pid, raw]) => [pid, Number(raw)])
      .filter(([pid, d]) => pid && Number.isFinite(d) && d !== 0);
    if (!entries.length) return [];

    const today = denverDay(this.now());
    const syncPlayerLedger = (pid) => {
      const rec = this.ensure(pid);
      rec.netProfit = Number.isFinite(rec.netProfit) ? rec.netProfit : 0;
      rec.peakNetProfit = Math.max(0, Number(rec.peakNetProfit) || 0);
      if (rec.profitDay && rec.profitDay !== today) {
        rec.netProfit = Math.max(rec.netProfit, rec.peakNetProfit - DAILY_DRAWDOWN_FLOOR);
      }
      rec.profitDay = today;
      return rec;
    };

    const losers = [];
    const winners = [];
    let totalLoss = 0;
    for (const [pid, delta] of entries) {
      if (delta < 0) {
        const rec = syncPlayerLedger(pid);
        rec.netProfit += delta;
        losers.push([pid, -delta]);
        totalLoss += -delta;
      } else {
        winners.push([pid, delta]);
      }
    }

    if (totalLoss <= 0 || !winners.length) {
      this.save();
      return [];
    }

    const results = [];
    for (const [winnerId, delta] of winners) {
      const rec = syncPlayerLedger(winnerId);
      rec.netProfit += delta;
      const globalNew = Math.max(0, rec.netProfit - rec.peakNetProfit);
      rec.peakNetProfit = Math.max(rec.peakNetProfit, rec.netProfit);

      let pairNew = 0;
      for (const [oppId, oppLoss] of losers) {
        const share = delta * (oppLoss / totalLoss);
        const [a, b] = winnerId < oppId ? [winnerId, oppId] : [oppId, winnerId];
        const pairKey = `${a}|${b}`;
        const pair = (this.doc.pairs[pairKey] ||= { net: 0, peakA: 0, peakB: 0 });
        if (winnerId === a) {
          pair.net += share;
          const gain = Math.max(0, pair.net - pair.peakA);
          pair.peakA = Math.max(pair.peakA, pair.net);
          pairNew += gain;
        } else {
          pair.net -= share;
          const bNet = -pair.net;
          const gain = Math.max(0, bNet - pair.peakB);
          pair.peakB = Math.max(pair.peakB, bNet);
          pairNew += gain;
        }
      }

      rec.dailyStatus = rec.dailyStatus?.day === today ? rec.dailyStatus : { day: today, amount: 0 };
      const room = Math.max(0, MAX_DAILY_STATUS_PROGRESS - rec.dailyStatus.amount);
      const creditable = Math.min(MAX_HAND_STATUS_PROGRESS, room, Math.round(Math.min(globalNew, pairNew)));
      if (creditable > 0) {
        rec.dailyStatus.amount += creditable;
        const r = this.recordPokerWin(winnerId, creditable, { tableCode, tableName, handNumber, pot });
        if (r) results.push({ playerId: winnerId, ...r });
      }
    }

    this.save();
    return results;
  }

  /** Public status view for a player (shown on Profile & Mobile main page). */
  status(playerOrId) {
    const pid = typeof playerOrId === 'string' ? playerOrId : playerOrId?.id;
    const rec = pid ? this.ensure(pid) : { level: 1, progress: 0, lifetimePokerWon: 0, handsCounted: 0, pendingRewards: [], lastWin: null, history: [] };
    const target = levelRequirement(rec.level);
    const pct = Math.max(0, Math.min(100, Math.round((rec.progress / target) * 1000) / 10));
    const nextLevel = rec.level + 1;
    const nextReward = rec.pendingRewards[0] || null;
    const previewLevel = nextReward ? nextReward.level : nextLevel;
    return {
      level: rec.level,
      title: tierTitleFor(rec.level),
      progress: rec.progress,
      target,
      remaining: Math.max(0, target - rec.progress),
      pct,
      lifetimePokerWon: rec.lifetimePokerWon,
      handsCounted: rec.handsCounted,
      nextLevel,
      nextTitle: tierTitleFor(nextLevel),
      nextLumpSum: lumpSumForLevel(nextLevel),
      unclaimedCount: rec.pendingRewards.length,
      pendingRewards: rec.pendingRewards.map((r) => ({
        id: r.id,
        level: r.level,
        title: tierTitleFor(r.level),
        lumpSum: r.lumpSum,
        topPrize: plinkoBoardForLevel(r.level)[0].cash,
        earnedAt: r.earnedAt,
      })),
      plinkoBoard: plinkoBoardForLevel(previewLevel),
      plinkoPreviewLevel: previewLevel,
      plinkoLumpSum: lumpSumForLevel(previewLevel),
      bigWinThreshold: bigWinThreshold(rec.level),
      lastWin: rec.lastWin || null,
      history: (rec.history || []).slice(0, 10),
    };
  }

  #grantBonus(playerId, bonusKind, receiptId) {
    if (!bonusKind) return null;

    if (bonusKind === 'pickaxe') {
      const res = this.shop?.grantWheelItem?.(playerId, PICKAXE_ITEM_ID);
      const item = ITEM[PICKAXE_ITEM_ID];
      if (res?.granted) {
        return {
          kind: 'pickaxe',
          id: PICKAXE_ITEM_ID,
          name: item?.name || "High-Roller's Diamond Pickaxe",
          emoji: item?.emoji || '⛏️',
          alreadyOwned: false,
          detail: 'Equipped for Acid Mines: 12× fill speed & +15% richer acid pools!',
        };
      }
      // Already owns the Diamond Pickaxe — award an unowned cool snail as a bonus if possible
      const fallbackSnail = this.#grantCoolSnail(playerId, `${receiptId}:alt-snail`);
      if (fallbackSnail) {
        return {
          ...fallbackSnail,
          detail: `You already wield the Diamond Pickaxe, so the pit boss threw in a ${fallbackSnail.name}!`,
        };
      }
      return {
        kind: 'pickaxe',
        id: PICKAXE_ITEM_ID,
        name: item?.name || "High-Roller's Diamond Pickaxe",
        emoji: '⛏️',
        alreadyOwned: true,
        detail: 'Already in your mining kit — keeping the big cash payout!',
      };
    }

    if (bonusKind === 'snail') {
      return this.#grantCoolSnail(playerId, receiptId);
    }

    if (bonusKind === 'gear') {
      return this.#grantFromPool(playerId, BUG_GEAR_POOL, 'gear', '⚔️', 'Moved into your Bug Gear bag in the General Store.');
    }

    if (bonusKind === 'tobacco') {
      return this.#grantFromPool(playerId, TOBACCO_POOL, 'tobacco', '🚬', 'Stashed in your Smoke Shop pocket — light it up at any poker table!');
    }

    return null;
  }

  #grantCoolSnail(playerId, receiptId) {
    if (!this.barn?.grantWheelBug) return null;
    const dex = this.barn.doc?.dex?.[playerId] || {};
    // Prefer Plinko-exclusive snails first, then any unowned cool snail, then any cool snail
    const unownedPlinko = PLINKO_SNAIL_IDS.filter((id) => !dex[id]);
    const unownedAll = ALL_COOL_SNAIL_IDS.filter((id) => !dex[id]);
    const pool = unownedPlinko.length ? unownedPlinko : unownedAll.length ? unownedAll : ALL_COOL_SNAIL_IDS;
    const species = pool[this.randInt(pool.length)];
    const spec = BUG_BY_ID[species];
    const bugRes = this.barn.grantWheelBug(playerId, species, `poker-plinko:${receiptId}`);
    return {
      kind: 'snail',
      id: species,
      species,
      name: spec?.name || species,
      sci: spec?.sci || '',
      archetype: spec?.archetype || 'Rare Snail',
      emoji: '🐌',
      where: bugRes?.where || 'barn',
      alreadyOwned: false,
      detail: bugRes?.where === 'farm'
        ? 'Rare cool snail! Stalls were full, so it moved safely into GFR Farms & your Bugdex.'
        : 'Rare cool snail! Moved straight into your Barn & Bugdex.',
    };
  }

  #grantFromPool(playerId, pool, kind, fallbackEmoji, grantedDetail) {
    if (!this.shop?.grantWheelItem) return null;
    const own = this.shop.doc?.inv?.[playerId]?.own || {};
    const unowned = pool.filter((id) => !own[id]);
    const choices = unowned.length ? unowned : pool;
    const chosen = choices[this.randInt(choices.length)];
    const res = this.shop.grantWheelItem(playerId, chosen);
    const item = res?.item || ITEM[chosen];
    if (res?.granted) {
      return {
        kind,
        id: chosen,
        name: item?.name || chosen,
        emoji: item?.emoji || fallbackEmoji,
        alreadyOwned: false,
        detail: grantedDetail,
      };
    }
    return {
      kind,
      id: chosen,
      name: item?.name || chosen,
      emoji: item?.emoji || fallbackEmoji,
      alreadyOwned: true,
      detail: `You already hold ${item?.name || chosen} — keeping your full cash payout!`,
    };
  }

  /**
   * Claim an earned level-up reward: either 'lump' (guaranteed cash) or 'plinko' (high-variance Vegas Plinko drop).
   * Idempotent and protected against concurrent double-claims.
   */
  claim(player, { mode = 'lump', rewardId = null } = {}) {
    if (!player?.id) throw new GameError('Sign in to claim your level-up prize.', 401);
    if (mode !== 'lump' && mode !== 'plinko') throw new GameError('Choose either lump sum or Plinko.', 400);
    if (this.claiming.has(player.id)) throw new GameError('Prize claim already in progress.', 409);

    this.claiming.add(player.id);
    try {
      const rec = this.ensure(player.id);
      if (!rec.pendingRewards.length) throw new GameError('No level-up prize waiting to be claimed.', 409);
      const idx = rewardId ? rec.pendingRewards.findIndex((r) => r.id === rewardId) : 0;
      if (idx < 0) throw new GameError('That level-up prize was already claimed.', 409);

      const [reward] = rec.pendingRewards.splice(idx, 1);
      const now = this.now();
      let outcome;

      if (mode === 'lump') {
        this.accounts.change(player, reward.lumpSum, 'poker-status-lump', `Poker Status Level ${reward.level} lump sum`);
        outcome = {
          rewardId: reward.id,
          level: reward.level,
          mode: 'lump',
          cash: reward.lumpSum,
          bonusItem: null,
          label: `$${reward.lumpSum.toLocaleString('en-US')} Lump Sum`,
          detail: `Guaranteed Level ${reward.level} cash added straight to your bankroll.`,
        };
      } else {
        const board = plinkoBoardForLevel(reward.level);
        const path = [];
        let rights = 0;
        for (let r = 0; r < PLINKO_ROWS; r++) {
          const bit = this.randInt(2);
          if (bit === 1) { rights += 1; path.push('R'); }
          else path.push('L');
        }
        const slot = board[rights];
        this.accounts.change(player, slot.cash, 'poker-status-plinko', `Poker Status Level ${reward.level} Plinko (${slot.badge})`);
        const bonusItem = this.#grantBonus(player.id, slot.bonusKind, reward.id);
        outcome = {
          rewardId: reward.id,
          level: reward.level,
          mode: 'plinko',
          path,
          slotIndex: rights,
          slot,
          board,
          cash: slot.cash,
          bonusItem,
          label: bonusItem ? `$${slot.cash.toLocaleString('en-US')} + ${bonusItem.name}` : `$${slot.cash.toLocaleString('en-US')} MEGA JACKPOT`,
          detail: bonusItem ? bonusItem.detail : `Outer-edge Plinko jackpot! $${slot.cash.toLocaleString('en-US')} credited to your bankroll.`,
        };
      }

      rec.history = [{ at: now, level: reward.level, mode, cash: outcome.cash, bonusName: outcome.bonusItem?.name || null, label: outcome.label }, ...(rec.history || [])].slice(0, MAX_HISTORY);
      this.save();

      return {
        outcome,
        bankroll: player.bankroll,
        status: this.status(player),
      };
    } finally {
      this.claiming.delete(player.id);
    }
  }
}
