// The General Store (v34): spend play money (never real money) on cosmetics, gags, oddities and bug supplies.
// Server-authoritative: the catalog, prices, ownership, equip slots and every effect live here. Purchases go
// through Accounts.change without `force`, so a balance can never go below zero; no refunds, no selling, no trading.
// One-of-a-kind items (`unique`) have a single owner recorded in `doc.unique`; buy() checks and writes it in one
// synchronous step, so two buyers can never both get the Moon.
// Seasonal items (`month`) are on the shelf during that calendar month only; what you bought stays yours.
// Gags (v36, formerly pranks) are one-time-use cartoon table effects with rate limits, a per-player opt-out and a
// per-table host switch. Avatar items can be re-fitted per player (nudge + size), stored here and drawn everywhere.
import { GameError } from './engine/game.js';
import { CATALOG, ITEM, TABS, AVATAR_SLOTS, BUG_SLOTS, GAG_RENAME, TOBACCO_NOTICE } from './catalog/index.js';
import { GEAR_CAP, DEFENSE_GEAR_CAP } from './engine/bout.js';
import { BOOST_XP, STALLS, STALL_COSTS, idOf } from './barn.js';
import { JAR_IDS, JAR_TIERS } from './engine/jars.js';

export const CONFIRM_OVER = 1000;          // purchases above this need { confirm: true }
export const MAX_STACK = 20;               // consumables you can hold of one kind
const MIN = 60e3, DAY = 86400e3;
export const USE_COOLDOWN_MS = { food: 15 * MIN, clean: 30 * MIN, mood: 30 * MIN, feeder: 0, heal: 0 };
export const FEEDER_MAX_AHEAD_MS = 60 * DAY;
export const GAG = { senderGapMs: 15e3, pairGapMs: 45e3, targetPerMin: 4, showMs: 6000 };
/** v37 tobacco moments: one per table per minute; extra ones queue (up to 5 ahead); kept 24h so a first-time
 *  viewer still sees each one once. showMs is how long the cartoon plays. */
export const SMOKE = { gapMs: 60e3, keepMs: 24 * 3600e3, maxAhead: 5, showMs: 9000 };
/** v52 spectacles: one per table per minute (no queue: a refused one is kept), and how long the overlay plays. */
export const SHOW = { gapMs: 60e3, showMs: 6000 };
export const FIT = { min: 0.4, max: 2.5, move: 24 };   // fit editor: size 40%..250%, nudge +-24 head units
const FIT_SLOTS = ['hat', 'eyes', 'face', 'neck', 'body', 'acc']; // not 'skin' (a shirt colour has nothing to place)
/** What one bug wears or holds in its stall: looks, battle gear, toy and mech fittings. */
export const WORN = BUG_SLOTS;
/** Copies of a worn bug item you can hold: one for every stall a barn can have. */
export const BUG_COPIES = STALLS + STALL_COSTS.length;
const CONSUMABLE = (x) => !!x.use;
const NO_PART = 'He only fits parts to a bug he has already worked on.';
/** One-time-use items (gags, tobacco): you can hold at most one of each, and using it uses it up. */
export const ONCE = (x) => !!x?.once;
/** The shop's calendar runs on Mountain time, so Halloween stock lasts through Halloween night. */
export const shopMonth = (ms) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'numeric' }).format(ms));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** What a client needs to draw an equipped item (no catalog on the client): avatar look, bug palette or bug overlay. */
export function lookOf(id) {
  const x = ITEM[id]; if (!x) return null;
  if (x.look) return { id, ...x.look };
  if (x.pal) return { id, pal: x.pal };
  if (x.shape) return { id, shape: x.shape };
  return { id };
}

export class Shop {
  constructor({ store, accounts, barn, now }) {
    this.store = store; this.accounts = accounts; this.barn = barn; this.now = now;
    this.doc = store.loadDoc('shop', { inv: {}, tablesOff: {}, smokes: {}, smokeOff: {} });
    this.doc.inv ||= {}; this.doc.unique ||= {}; this.doc.tablesOff ||= {}; this.doc.smokes ||= {}; this.doc.smokeOff ||= {};
    this.migrate();
    for (const pid of Object.keys(this.doc.inv)) this.settleJar(pid, true);
    this.gags = new Map(); // table code -> recent gag events (memory only; they're gone in seconds anyway)
    this.gagLog = new Map();
    this.showAt = new Map(); // table code -> when its last spectacle played (memory only, like the gag rate limits)
  }
  /** v36: pranks became one-time-use gags. Old prank ids are renamed (rubber chicken -> spaghetti noodle) and
   *  capped at one of each; the old opt-out carries over. Also repairs faun cigarettes stored under the bare id
   *  'filtered' (unusable) as 'tob-filtered'. Idempotent; runs on every boot. */
  migrate() {
    let dirty = false;
    for (const [pid, iv] of Object.entries(this.doc.inv)) {
      iv.own ||= {}; iv.eq ||= {}; iv.used ||= {}; iv.fit ||= {};
      for (const [old, id] of Object.entries({ ...GAG_RENAME, filtered: 'tob-filtered' })) if (iv.own[old]) { iv.own[id] = Math.max(iv.own[id] || 0, iv.own[old]); delete iv.own[old]; dirty = true; }
      for (const old of ['mine-permit8', 'mine-permit12', 'mine-permitearl']) if (iv.own[old]) { iv.own['mine-permit13'] = 1; delete iv.own[old]; dirty = true; }
      for (const id of Object.keys(iv.own)) if (ONCE(ITEM[id]) && iv.own[id] > 1) { iv.own[id] = 1; dirty = true; }
      // anything bought before it became one of a kind: the first owner on file is the owner
      for (const id of Object.keys(iv.own)) if (ITEM[id]?.unique && !this.doc.unique[id]) { this.doc.unique[id] = pid; dirty = true; }
      if ('noPranks' in iv) { iv.noGags = !!iv.noPranks; delete iv.noPranks; dirty = true; }
      // an equipped item sits in the slot it is sold for: defense gear used to share the one battle gear slot
      for (const [slot, id] of Object.entries(iv.eq)) { const to = ITEM[id]?.slot; if (to && to !== slot) { if (!iv.eq[to]) iv.eq[to] = id; delete iv.eq[slot]; dirty = true; } }
      // looks, toys, and gear belong to one bug: what "your bug" had on before stalls goes on the partner (owned either way)
      const partner = this.barn?.doc?.pens?.[pid];
      for (const slot of WORN) if (iv.eq[slot]) { if (partner) (((iv.bugEq ||= {})[idOf(partner)] ||= {})[slot] ??= iv.eq[slot]); delete iv.eq[slot]; dirty = true; }
      if (!iv.bugUsed && partner && Object.keys(iv.used || {}).length) { iv.bugUsed = { [idOf(partner)]: { ...iv.used } }; dirty = true; }
    }
    if (dirty) this.save();
  }
  // Old permits have already been consolidated by migrate(). Keep the souvenirs.
  // Cash, ledger row and receipt commit together even when the last 200 transactions roll over.
  refundShaft13() {
    const drafts = [];
    for (const [pid, { own }] of Object.entries(this.doc.inv)) {
      const p = this.store.players?.[pid];
      if (!p || p.mining?.shaft13Refund) continue;
      const permit = own['mine-permit13'] ? 1 : 0;
      const copies = own['part-hoist'];
      const hoists = Number.isSafeInteger(copies) && copies > 0 ? copies : 0;
      if (!permit && !hoists) continue;
      this.accounts.ensure(p);
      const amount = permit * ITEM['mine-permit13'].price + hoists * ITEM['part-hoist'].price;
      const draft = { ...p, mining: { ...p.mining, shaft13Refund: { permit, hoists, amount, at: this.now() } } };
      const items = [permit && 'Shaft 13 Permit', hoists && `Hoist Claw ×${hoists}`].filter(Boolean);
      this.accounts.change(draft, amount, 'shaft13-refund', `General Store: refunded ${items.join(' and ')}`, { save: false });
      drafts.push(draft);
    }
    if (drafts.length) this.store.commitPlayerDrafts(drafts);
  }
  save() { this.store.saveDoc('shop', this.doc); }

  /** Grant a catalog item won on the Promptness Wheel. Returns { granted, alreadyOwned, item }. */
  grantWheelItem(pid, itemId) {
    const item = ITEM[itemId];
    if (!item) return { granted: false, alreadyOwned: false, item: null };
    const iv = this.inv(pid);
    iv.own ||= {};
    const cur = iv.own[itemId] || 0;
    if (ONCE(item)) {
      if (cur >= 1) return { granted: false, alreadyOwned: true, item };
      iv.own[itemId] = 1;
      this.save();
      return { granted: true, alreadyOwned: false, item };
    }
    if (CONSUMABLE(item)) {
      if (cur >= MAX_STACK) return { granted: false, alreadyOwned: true, item };
      iv.own[itemId] = cur + 1;
      this.save();
      return { granted: true, alreadyOwned: false, item };
    }
    if (cur >= 1) return { granted: false, alreadyOwned: true, item };
    iv.own[itemId] = 1;
    this.save();
    return { granted: true, alreadyOwned: false, item };
  }
  inv(pid) { this.settleJar(pid); const iv = (this.doc.inv[pid] ||= { own: {}, eq: {}, used: {}, bugUsed: {}, fit: {}, noGags: false }); iv.fit ||= {}; iv.bugEq ||= {}; iv.bugUsed ||= {}; return iv; }
  hatched(pid) { return this.barn.petView(pid).pen?.stage === 'creature'; }
  /** What each living bug has on, by bug id: { slot: item id }. A buried bug's things are back in the bag. */
  worn(pid) {
    const iv = this.doc.inv[pid], bugs = (this.barn?.bugs?.(pid) || []).filter((pen) => pen.stage === 'creature').map(idOf);
    return Object.fromEntries(bugs.map((id) => [id, Object.fromEntries(Object.entries(iv?.bugEq?.[id] || {}).filter(([, item]) => iv.own[item]))]));
  }

  /** What the store page needs. Bug tabs and items only once your egg has hatched. */
  view(p) {
    const iv = this.inv(p.id); const hatched = this.hatched(p.id);
    const month = shopMonth(this.now());
    const items = CATALOG.filter((x) => (hatched || x.kind !== 'bug') && (!x.month || x.month === month || iv.own[x.id]) && ((!x.award && !x.retired) || iv.own[x.id]));
    const tabs = TABS.filter((t) => !t.hidden && (hatched || !t.bug) && (t.id !== 'seasonal' || items.some((x) => x.cat === 'seasonal')));
    this.accounts.ensure(p);
    // who holds each one-of-a-kind item (a name only; hidden and departed owners stay anonymous)
    const taken = Object.fromEntries(Object.entries(this.doc.unique).map(([id, pid]) => { const o = this.store.players?.[pid]; return [id, o && !o.hidden ? o.name : 'somebody']; }));
    return { tabs, items, taken, own: iv.own, eq: iv.eq, bugEq: this.worn(p.id), bugCopies: BUG_COPIES, hatched, bankroll: p.bankroll, noGags: !!iv.noGags, noSmoke: !!iv.noSmoke, tobaccoNotice: TOBACCO_NOTICE, confirmOver: CONFIRM_OVER, serverNow: this.now(), month, used: iv.used, bugUsed: iv.bugUsed || {}, fit: iv.fit, fitLimits: FIT };
  }
  buy(p, id, { confirm = false, bug = null, equip = false } = {}) {
    const x = ITEM[id];
    if (!x) throw new GameError('The shopkeeper has never heard of that.', 404);
    if (x.award) throw new GameError('That one has to be earned.', 409);
    if (x.retired) throw new GameError('The shopkeeper stopped stocking those.', 409); // off the shelf for good; what you hold still works
    const iv = this.inv(p.id);
    if (x.kind === 'bug' && !this.hatched(p.id)) throw new GameError('Bug supplies are for folks with a hatched bug.', 409);
    if (x.slot === 'part' && !this.barn.penOf(p.id, bug)?.evo) throw new GameError(NO_PART, 409);
    if (x.gym) { // gym gear goes on one bug (the partner unless named) and lives on that bug, not in the bag
      const pen = this.barn.gymGearFor(p.id, bug, x.gym);
      if (x.price > CONFIRM_OVER && confirm !== true) throw new GameError(`That costs $${x.price.toLocaleString('en-US')}. Please confirm.`, 428);
      this.accounts.requireFunds(p, x.price, x.name);
      this.accounts.change(p, -x.price, 'shop', `General Store: ${x.name} for ${pen.name}`);
      const fitted = this.barn.fitGymGear(p.id, pen, x.gym);
      return { ...this.view(p), gymGear: { id, ...fitted } };
    }
    if (ONCE(x)) { if (iv.own[id]) throw new GameError('One at a time: use the one you have first.', 409); }
    else if (CONSUMABLE(x)) { if ((iv.own[id] || 0) >= MAX_STACK) throw new GameError(`You can only hold ${MAX_STACK} of those.`, 409); }
    else if (WORN.includes(x.slot)) { if ((iv.own[id] || 0) >= BUG_COPIES) throw new GameError('You have one for every stall already.', 409); } // one bug wears one: a second bug needs its own
    else if (iv.own[id]) throw new GameError('You already own that.', 409);
    if (x.month && x.month !== shopMonth(this.now())) throw new GameError(`The shopkeeper packed those away. Back in ${MONTHS[x.month - 1]}.`, 409);
    if (x.unique && this.doc.unique[id]) throw new GameError('There was only ever the one, and it is spoken for.', 409);
    if (x.price > CONFIRM_OVER && confirm !== true) throw new GameError(`That costs $${x.price.toLocaleString('en-US')}. Please confirm.`, 428);
    this.accounts.requireFunds(p, x.price, x.name);
    this.accounts.change(p, -x.price, 'shop', `General Store: ${x.name}`); // never forced: can't go below zero
    iv.own[id] = (iv.own[id] || 0) + 1;
    if (x.unique) this.doc.unique[id] = p.id;
    // the first one in a slot goes straight on (or replaces when `equip` is set): you, or the bug it was bought for (the partner unless named)
    if (WORN.includes(x.slot)) {
      const pen = this.barn.penOf(p.id, bug);
      if (pen?.stage === 'creature') {
        const slots = (iv.bugEq[idOf(pen)] ||= {});
        if (equip) slots[x.slot] = id;
        else slots[x.slot] ??= id;
      }
    }
    else if (x.slot && !iv.eq[x.slot]) iv.eq[x.slot] = id;
    this.save();
    return this.view(p);
  }
  /** Put on or take off (`id` null, with its `slot`). Looks and battle gear go on one bug: `bug`, or the partner. */
  equip(p, { id, slot, bug = null }) {
    const iv = this.inv(p.id), x = id == null ? null : ITEM[id];
    if (id == null && ![...AVATAR_SLOTS, ...BUG_SLOTS].includes(slot)) throw new GameError('No such slot.', 400);
    if (id != null && (!x || !iv.own[id])) throw new GameError('You don\'t own that.', 404);
    if (x && !x.slot) throw new GameError('That isn\'t something you wear.', 400);
    const to = x ? x.slot : slot;
    if (x && to === 'toy' && !this.hatched(p.id)) throw new GameError('You need a hatched bug for that.', 409);
    if (!WORN.includes(to)) { if (x) iv.eq[to] = id; else delete iv.eq[to]; }
    else {
      const pen = this.barn.penOf(p.id, bug), worn = this.worn(p.id);
      if (pen?.stage !== 'creature') { if (x) throw new GameError('You need a hatched bug for that.', 409); }
      else if (!x) delete iv.bugEq[idOf(pen)]?.[to];
      else if (to === 'part' && !pen.evo) throw new GameError(NO_PART, 409);
      else {
        // every copy is on another bug: it comes off the first of them. Buy another to dress both.
        const others = Object.keys(worn).filter((b) => Number(b) !== idOf(pen) && worn[b][to] === id);
        if (others.length >= iv.own[id]) delete iv.bugEq[others[0]][to];
        (iv.bugEq[idOf(pen)] ||= {})[to] = id;
      }
      for (const b of Object.keys(iv.bugEq)) if (!(b in worn)) delete iv.bugEq[b]; // a bug that is gone wears nothing
    }
    this.save();
    return this.view(p);
  }
  /** Use a consumable on your bug: food (a real feed, and a packed lunch for its next fight), feeder (keeps its needs full), and the retired mister and heat lamp. */
  use(p, id, { bug = null } = {}) {
    const x = ITEM[id]; const iv = this.inv(p.id);
    if (!x || !CONSUMABLE(x)) throw new GameError('That can\'t be used.', 400);
    if (!iv.own[id]) throw new GameError('You don\'t have any of those.', 404);
    if (x.use === 'jar') throw new GameError('A jar is for a wild bug. Take it down the mine.', 409);
    if (x.use === 'heal') { // on one bug (the partner unless named): the barn checks it can take it before one is spent
      const healed = this.barn.healBy(p.id, bug, x.hp);
      iv.own[id] -= 1; if (!iv.own[id]) delete iv.own[id];
      this.save();
      return { ...this.view(p), healed };
    }
    const target = this.barn.refresh(p.id, bug);
    if (!target || target.stage !== 'creature') throw new GameError('You need a hatched bug for that.', 409);
    const targetId = idOf(target), used = (iv.bugUsed ||= {})[targetId] ||= {};
    const now = this.now(); const cd = USE_COOLDOWN_MS[x.use] || 0;
    if (cd && now - (used[x.use] || 0) < cd) throw new GameError('Your bug needs a little while before the next one.', 429);
    // `days` (the feeder, and Golden Ambrosia) keeps Fed and Mood full that long (half as long for Rares); checked before anything is spent
    const feederMs = x.days ? (this.barn.feederMsFor ? this.barn.feederMsFor(target, x.days * DAY) : x.days * DAY) : 0;
    if (feederMs && Math.max(now, target.feederUntil || 0) + feederMs - now > FEEDER_MAX_AHEAD_MS) throw new GameError('The feeder is already stocked for the next two months.', 409);
    let fed = null;
    if (x.use !== 'feeder') {
      // snapshot lunch and XP on the already-refreshed target before boost mutates it
      const priorLunch = x.use === 'food' ? (target.lunch || null) : null, priorXp = target.xp || 0;
      this.barn.boost(p.id, x.use === 'food' ? { stat: 'hunger', gain: x.food, fed: true, unfade: true, lunch: { name: x.name, heal: x.heal } } : { stat: 'mood', gain: 40, xp: BOOST_XP }, bug);
      if (x.use === 'food') {
        const pen = this.barn.penOf(p.id, bug) || this.barn.refresh(p.id);
        const lunchKept = !!(priorLunch && priorLunch.heal > (x.heal || 0));
        fed = { id: idOf(pen), name: pen.name, item: x.name, food: x.food, xp: (pen.xp || 0) - priorXp, lunch: pen.lunch || null, lunchKept, needs: this.barn.needs(pen, now) };
      }
    }
    if (feederMs) this.barn.addFeeder(p.id, feederMs, bug);
    iv.own[id] -= 1; if (!iv.own[id]) delete iv.own[id];
    used[x.use] = now; iv.used[x.use] = now; this.save();
    return fed ? { ...this.view(p), fed } : this.view(p);
  }
  /** Specimen jars carried (total, or one specific jar tier), and spending one on a throw (server/pvp.js, circuit.js). */
  jars(pid, jarId = null) {
    this.settleJar(pid);
    const own = this.doc.inv[pid]?.own;
    if (!own) return 0;
    if (jarId) return own[jarId] || 0;
    return JAR_IDS.reduce((n, id) => n + (own[id] || 0), 0);
  }
  jarsByKind(pid) {
    this.settleJar(pid);
    const own = this.doc.inv[pid]?.own || {};
    return Object.fromEntries(JAR_IDS.map((id) => [id, own[id] || 0]));
  }
  pickDefaultJar(pid) {
    const own = this.jarsByKind(pid);
    if (own.jar > 0) return 'jar';
    for (const id of JAR_IDS) if (own[id] > 0) return id;
    return 'jar';
  }
  writeJars(pid, count, pending, jarId = 'jar') {
    const iv = this.doc.inv[pid];
    const next = { ...iv, own: { ...iv.own } };
    if (count) next.own[jarId] = count; else delete next.own[jarId];
    if (pending) next.pendingJar = { ...pending, item: jarId }; else delete next.pendingJar;
    const doc = { ...this.doc, inv: { ...this.doc.inv, [pid]: next } };
    this.store.saveDoc('shop', doc); this.doc = doc;
  }
  /** Recover an interrupted throw against its Barn catch or Shaft 13 attempt receipt. */
  settleJar(pid, startup = false) {
    const iv = this.doc.inv[pid], pending = iv?.pendingJar;
    if (!pending) return;
    const item = pending.item || 'jar';
    // Valley attempts pay even on a miss. Only a process interruption
    // before the valley checkpoint can leave the debit without its receipt.
    const paid = pending.valley
      ? !startup || this.store.loadDoc('valley', null)?.profiles?.[pid]?.lastJar === pending.valley
      : this.barn.wildCaught(pending.wildId, pending.battleId);
    const refund = paid ? 0 : 1;
    this.writeJars(pid, (iv.own?.[item] || 0) + refund, null, item);
  }
  takeJar(pid, pending, jarId = null) {
    const item = jarId || this.pickDefaultJar(pid);
    if (!JAR_TIERS[item]) return false;
    const count = this.jars(pid, item);
    if (!count) return false;
    this.writeJars(pid, count - 1, pending, item);
    return item;
  }
  grantItem(pid, id, qty = 1) {
    const x = ITEM[id];
    if (!x || qty <= 0) return 0;
    const iv = this.inv(pid);
    const cur = iv.own[id] || 0, next = Math.min(MAX_STACK, cur + qty);
    if (next === cur) return 0;
    iv.own[id] = next;
    this.save();
    return next - cur;
  }
  setNoGags(p, on) { this.inv(p.id).noGags = !!on; this.save(); return this.view(p); }
  /** v37: don't show me tobacco moments at tables (default: shown). */
  setNoSmoke(p, on) { this.inv(p.id).noSmoke = !!on; this.save(); return this.view(p); }
  /** Fit editor: nudge (x, y in head/body units) and size (40%..250%) of one avatar item you own; reset clears it. */
  setFit(p, { id, x, y, s, reset }) {
    const it = ITEM[id]; const iv = this.inv(p.id);
    if (!it || !iv.own[id]) throw new GameError('You don\'t own that.', 404);
    if (!FIT_SLOTS.includes(it.slot)) throw new GameError('That item has nothing to adjust.', 400);
    if (reset) delete iv.fit[id];
    else {
      const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
      const f = { x: Math.round(clamp(n(x, 0), -FIT.move, FIT.move) * 2) / 2, y: Math.round(clamp(n(y, 0), -FIT.move, FIT.move) * 2) / 2, s: Math.round(clamp(n(s, 1), FIT.min, FIT.max) * 100) / 100 };
      if (!f.x && !f.y && f.s === 1) delete iv.fit[id]; else iv.fit[id] = f;
    }
    this.save(); return this.view(p);
  }

  /** For avatars everywhere: the ids worn in each avatar slot (only things you still own). */
  wearOf(pid) {
    const iv = this.doc.inv[pid]; if (!iv) return null;
    const w = {}; for (const s of AVATAR_SLOTS) if (iv.eq?.[s] && iv.own?.[iv.eq[s]]) { w[s] = lookOf(iv.eq[s]); const f = iv.fit?.[iv.eq[s]]; if (f) w[s].fit = f; }
    return Object.keys(w).length ? w : null;
  }
  /** For the barn: what one bug (the partner unless named) has on and its bonuses, capped. */
  bugStyle(pid, bug) {
    const iv = this.doc.inv[pid]; if (!iv) return {};
    const target = bug ?? idOf(this.barn?.doc?.pens?.[pid] || {});
    const on = { ...iv.bugEq?.[target] };
    const toyId = on.toy ?? (bug == null ? iv.eq.toy : null);
    if (toyId) on.toy = toyId;
    const out = {}; for (const s of BUG_SLOTS) if (on[s] && iv.own[on[s]]) out[s] = on[s];
    const kit = Object.fromEntries(['gear', 'defense', 'toy', 'part', 'bugskin', 'bughat', 'bugacc'].map((s) => [s, out[s] || null]));
    for (const s of ['bugskin', 'bughat', 'bugacc']) if (out[s]) out[s] = lookOf(out[s]);
    out.gearBonus = Math.min(GEAR_CAP, ITEM[out.gear]?.gear || 0);
    out.defenseBonus = Math.min(ITEM[out.defense]?.mythril ? DEFENSE_GEAR_CAP : GEAR_CAP, ITEM[out.defense]?.defense || 0);
    if (ITEM[out.defense]?.mythril) out.mythril = true;
    out.toyMood = Math.min(20, ITEM[out.toy]?.mood || 0);
    out.toyXp = Math.min(20, ITEM[out.toy]?.xp || 0); // a day, earned by the bug on its own (server/barn.js accrue)
    out.kit = kit;
    return out;
  }
  /** A deleted account's one-of-a-kind items go back on the shelf. */
  /** Tobacco a player is holding (unused, so still theirs to lose in a mine bug battle). */
  tobaccoOf(pid) { const iv = this.doc.inv[pid]; return iv ? CATALOG.filter((x) => x.kind === 'tobacco' && iv.own[x.id]).map((x) => x.id) : []; }
  /**
   * A mine bug battle's spoils (server/pvp.js): the loser's tobacco goes to the winner in one shop.json write, keyed by
   * the raid so it never moves twice. You can only hold one of each, so a duplicate is smoked on the spot instead.
   */
  applyRaid(rec) {
    this.doc.raids ||= {};
    if (this.doc.raids[rec.id]) return this.doc.raids[rec.id];
    const from = this.doc.inv[rec.loser], to = this.inv(rec.winner), moved = [], smoked = [];
    for (const id of rec.tobacco || []) {
      if (!from?.own[id] || ITEM[id]?.kind !== 'tobacco') continue;
      delete from.own[id];
      if (to.own[id]) smoked.push(id); else { to.own[id] = 1; moved.push(id); }
    }
    this.doc.raids[rec.id] = { moved, smoked };
    const ids = Object.keys(this.doc.raids); if (ids.length > 300) for (const id of ids.slice(0, ids.length - 300)) delete this.doc.raids[id];
    this.save();
    return this.doc.raids[rec.id];
  }
  forget(pid) { delete this.doc.inv[pid]; for (const [id, owner] of Object.entries(this.doc.unique)) if (owner === pid) delete this.doc.unique[id]; this.save(); }

  // ----- gags (one-time use) -----
  tableInfo(code, viewerId) {
    const now = this.now();
    const list = (this.gags.get(code) || []).filter((e) => now - e.at < GAG.showMs);
    this.gags.set(code, list);
    const iv = this.doc.inv[viewerId];
    const mine = (kind, f) => (viewerId ? CATALOG.filter((x) => x.kind === kind && iv?.own[x.id]).map(f) : []);
    return {
      gagsOff: !!this.doc.tablesOff[code], gags: list, myGags: mine('gag', (x) => ({ id: x.id, name: x.name, emoji: x.emoji, pix: x.pix })), noGags: !!iv?.noGags,
      myShows: mine('spectacle', (x) => ({ id: x.id, name: x.name, emoji: x.emoji, fx: x.fx, price: x.price })),
      smokeOff: !!this.doc.smokeOff[code], smokes: this.smokesAt(code), mySmokes: mine('tobacco', (x) => ({ id: x.id, name: x.name, emoji: x.emoji, art: x.art })), noSmoke: !!iv?.noSmoke, smokeGapMs: SMOKE.gapMs,
    };
  }
  /** Tobacco moments at a table from the last 24h (older ones are dropped). Each has `at`, when it plays. */
  smokesAt(code) {
    const now = this.now(); const all = this.doc.smokes[code] || [];
    const keep = all.filter((e) => now - e.at < SMOKE.keepMs);
    if (keep.length !== all.length) { if (keep.length) this.doc.smokes[code] = keep; else delete this.doc.smokes[code]; this.save(); }
    return keep;
  }
  setSmokeOff(t, p, off) {
    if (t.hostId !== p.id) throw new GameError('Only the host can change that.', 403);
    if (off) this.doc.smokeOff[t.code] = true; else delete this.doc.smokeOff[t.code];
    this.save();
  }
  /** Light up a tobacco item at a table you're seated at: it is used up, and everyone watching the table sees the
   *  moment once. One per table per minute; if one is already playing, it waits its turn (queued, up to 5 ahead).
   *  Every check runs first, so a refused one (host switch, not seated, queue full) is kept. Touches nothing else. */
  smoke(t, p, { item }) {
    const x = ITEM[item];
    if (!x || x.kind !== 'tobacco') throw new GameError('That isn\'t from the Smoke Shop.', 400);
    const iv = this.doc.inv[p.id];
    if (!iv?.own[item]) throw new GameError('Buy one at the Smoke Shop in the General Store first. It\'s one-time use.', 403);
    if (this.doc.smokeOff[t.code]) throw new GameError('The host has turned the Smoke Shop off at this table.', 403);
    if (!t.seats.some((s) => s && s.playerId === p.id)) throw new GameError('Take a seat first.', 403);
    if (t.status === 'closed') throw new GameError('This table is closed.', 409);
    const now = this.now(); const list = this.smokesAt(t.code);
    const lastAt = list.reduce((m, e) => Math.max(m, e.at), -Infinity);
    const at = Math.max(now, lastAt + SMOKE.gapMs);
    if (list.filter((e) => e.at + SMOKE.showMs > now).length >= SMOKE.maxAhead) throw new GameError('Guntrad\'s lighter is booked up. Try again in a few minutes.', 429);
    delete iv.own[item]; // one-time use
    const ev = { id: `s${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, at, made: now, from: p.id, fromName: p.name, item: x.id, name: x.name, art: x.art, emoji: x.emoji };
    this.doc.smokes[t.code] = [...list, ev].slice(-40);
    this.save();
    return ev;
  }
  /** v52: put on a spectacle at a table you're seated at. It is used up and everyone at the table sees it once.
   *  It follows the gag switches: the host's per-table switch, and it is hidden (not refused) for players who opted
   *  out. One per table per minute. Every check runs first, so a refused one is kept. Touches nothing else. */
  spectacle(t, p, { item }) {
    const x = ITEM[item];
    if (!x || x.kind !== 'spectacle') throw new GameError('That isn\'t a spectacle.', 400);
    const iv = this.doc.inv[p.id];
    if (!iv?.own[item]) throw new GameError('Buy one in the Spectacles department of the General Store first. It\'s one-time use.', 403);
    if (this.doc.tablesOff[t.code]) throw new GameError('The host has turned gags and spectacles off at this table.', 403);
    if (!t.seats.some((s) => s && s.playerId === p.id)) throw new GameError('Take a seat first.', 403);
    if (t.status === 'closed') throw new GameError('This table is closed.', 409);
    const now = this.now(); const last = this.showAt.get(t.code) || -Infinity;
    if (now - last < SHOW.gapMs) throw new GameError(`One spectacle at a time. The crew needs ${Math.ceil((SHOW.gapMs - (now - last)) / 1000)} more seconds to sweep up.`, 429);
    this.showAt.set(t.code, now);
    delete iv.own[item]; this.save(); // one-time use
    return { id: `v${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, at: now, from: p.id, fromName: p.name, item: x.id, name: x.name, emoji: x.emoji, fx: x.fx, line: x.line };
  }
  setTableOff(t, p, off) {
    if (t.hostId !== p.id) throw new GameError('Only the host can change that.', 403);
    if (off) this.doc.tablesOff[t.code] = true; else delete this.doc.tablesOff[t.code];
    this.save();
  }
  /** Fire a gag at a seated player: it is used up. Returns the event to broadcast. Touches nothing at the table.
   *  Every check runs before the item is spent, so a refused gag (rate limit, opt-out, host switch) is kept. */
  gag(t, p, { item, target }) {
    const x = ITEM[item];
    if (!x || x.kind !== 'gag') throw new GameError('That isn\'t a gag.', 400);
    const iv = this.doc.inv[p.id];
    if (!iv?.own[item]) throw new GameError('Buy one at the General Store first. Gags are one-time use.', 403);
    if (this.doc.tablesOff[t.code]) throw new GameError('The host has turned gags off at this table.', 403);
    const seated = (id) => t.seats.some((s) => s && s.playerId === id);
    if (!seated(p.id)) throw new GameError('Take a seat first.', 403);
    if (!seated(target) || target === p.id) throw new GameError('Pick someone else at the table.', 400);
    if (this.doc.inv[target]?.noGags) throw new GameError('They\'ve opted out of gags.', 403);
    const now = this.now(); const key = (a) => (this.gagLog.get(a) || []).filter((e) => now - e.at < 60e3);
    const mine = key(p.id);
    if (mine.length && now - mine[mine.length - 1].at < GAG.senderGapMs) throw new GameError('Reloading… give it a few seconds.', 429);
    if (mine.some((e) => e.to === target && now - e.at < GAG.pairGapMs)) throw new GameError('Give them a moment to dry off.', 429);
    const theirs = [...this.gagLog.values()].flat().filter((e) => e.to === target && now - e.at < 60e3);
    if (theirs.length >= GAG.targetPerMin) throw new GameError('They\'ve been gagged plenty this minute.', 429);
    this.gagLog.set(p.id, [...mine, { at: now, to: target }]);
    delete iv.own[item]; this.save(); // one-time use
    const ev = { id: `${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, at: now, from: p.id, fromName: p.name, to: target, effect: x.effect, item: x.id, emoji: x.emoji, pix: x.pix };
    const list = (this.gags.get(t.code) || []).filter((e) => now - e.at < GAG.showMs);
    list.push(ev); this.gags.set(t.code, list.slice(-12));
    return ev;
  }
}
