// One-time: when bug gear, toys and the feeder got cheaper, everyone who had paid an old price gets the difference back,
// for every copy they bought. Quietly: no note or banner, just the line in their history. Once per player: the refund's own
// ledger type and migrations.json each say it is done.
import path from 'node:path';
import { readJsonl } from './admin/telemetry.js';

export const GEAR_REFUND_ID = 'bug gear price cut';
export const GEAR_REFUND_TYPE = 'shop-refund';
// The old price and the price it dropped to, by the name in the ledger. Frozen: a later price change must not alter what is owed.
export const CUTS = {
  'Claw Sharpener': [600, 300], 'Six Tiny Boots': [900, 450], 'Gilded Mandibles': [6000, 2000],
  'Polished Shell Wax': [300, 150], 'Acorn Helmet': [1500, 600], 'Leaf Shield': [2500, 1200], 'Beetle Plate Armour': [20000, 4000],
  'Shiny Pebble': [60, 50], 'Tiny Dung Ball': [90, 75], 'Leaf Maze': [300, 150], 'Little Mirror': [450, 250], 'Bug Wheel': [900, 400],
  'Bark Castle': [2500, 800], 'Disco Ball (tiny)': [6000, 1500], 'Automatic Feeder (14 days)': [2500, 600],
};
const PREFIX = 'General Store: ';
export const GEAR_REFUND_NOTE = 'General Store: price refund';

/** What one purchase is owed: nothing unless it is one of these items, bought at its old price. */
const owed = (row) => {
  if (row.type !== 'shop' || !row.note?.startsWith(PREFIX)) return 0;
  const name = row.note.slice(PREFIX.length), cut = Object.hasOwn(CUTS, name) && CUTS[name];
  return cut && row.amt === -cut[0] ? cut[0] - cut[1] : 0;
};

/** Safe to call on every boot. */
export function creditGearRefunds({ store, accounts, now = () => Date.now() } = {}) {
  const ledger = readJsonl(path.join(store.dir, 'ledger.jsonl')), credited = [];
  const doc = store.loadDoc('migrations', { done: {} }), prev = doc.done[GEAR_REFUND_ID] || {}, paid = new Set(prev.ids || []);
  for (const player of Object.values(store.players || {})) {
    if (!player?.id || paid.has(player.id)) continue;
    // the ledger has everything, a player's own history the last 200: the same purchase in both is one purchase
    const rows = new Map();
    for (const r of [...ledger.filter((x) => x.p === player.id), ...(player.txns || []).map((x) => ({ t: x.t, type: x.type, amt: x.amount, bal: x.balance, note: x.note }))]) rows.set(`${r.t}|${r.type}|${r.amt}|${r.bal}|${r.note}`, r);
    const list = [...rows.values()];
    if (list.some((r) => r.type === GEAR_REFUND_TYPE)) continue;
    const amount = list.reduce((sum, r) => sum + owed(r), 0);
    if (!amount) continue;
    accounts.change(player, amount, GEAR_REFUND_TYPE, GEAR_REFUND_NOTE);
    credited.push({ id: player.id, name: player.name, amount });
  }
  if (credited.length) {
    doc.done[GEAR_REFUND_ID] = { at: prev.at || now(), ids: [...paid, ...credited.map((c) => c.id)] };
    store.saveDoc('migrations', doc);
  }
  return { credited };
}
