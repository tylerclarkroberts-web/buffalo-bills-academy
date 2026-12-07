// The Briefcase: a look at everything a player is holding.
// Sources: the General Store bag (shop.json), cigarettes bummed off mine NPCs (npcs.json),
// and gym gear currently on a bug. Bugs themselves live in the Barn — we only link there.
// view() is read-only and never writes a document. Feeding or healing a bug from the page goes through the shop.
import { ITEM } from './catalog/index.js';
import { idOf } from './barn.js';
import { GEAR, gearOn, gymReadyAt } from './engine/gym.js';

/** Cigarettes pocketed from miners. A keepsake count in npcs.json, not a Smoke Shop item. */
export const BUMMED = {
  id: 'bummed-smokes',
  name: 'Bummed Smokes',
  emoji: '🚬',
  desc: 'Cigarettes pocketed from miners down in the Acid Mines. A keepsake — the Smoke Shop never sees them.',
  used: 'Bummed in the Acid Mines',
  cat: 'tobacco',
  kind: 'keepsake',
  adult: true,
};

export const GROUPS = [
  { id: 'smokes', label: 'Smokes' },
  { id: 'mine', label: 'Mine' },
  { id: 'bugs', label: 'Bugs' },
  { id: 'table', label: 'Table' },
  { id: 'style', label: 'Style' },
  { id: 'house', label: 'House' },
];

const GROUP_OF = {
  tobacco: 'smokes',
  mine: 'mine',
  food: 'bugs', toys: 'bugs', bugstyle: 'bugs', bugcare: 'bugs', gear: 'bugs', gymgear: 'bugs', parts: 'bugs',
  gags: 'table', spectacles: 'table',
  hats: 'style', face: 'style', clothes: 'style', skins: 'style', extras: 'style',
  oddities: 'house', furnishings: 'house', unique: 'house', seasonal: 'house',
};

export function groupOf(x) {
  if (x?.id === BUMMED.id) return 'smokes';
  return GROUP_OF[x?.cat] || 'house';
}

/** Where the player actually uses this, in a short line. */
export function usedFor(x) {
  if (x?.id === BUMMED.id) return BUMMED.used;
  if (x?.use === 'jar') return 'Throw it in the mines or on the circuit';
  if (x?.use === 'food') return 'Feed to a bug';
  if (x?.use === 'heal') return 'Heal a bug';
  if (x?.use === 'feeder') return 'Stock on a bug in the Barn (14d full needs)';
  if (x?.use) return 'Use in the barn';
  if (x?.kind === 'tobacco') {
    if (x.id === 'tob-rollie' || x.id === 'tob-filtered') return 'Give to Calhoun, or light up at a table';
    return 'Light up at a Hold\'em table';
  }
  if (x?.kind === 'mine') return 'Used in the Acid Mines';
  if (x?.kind === 'gag' || x?.kind === 'spectacle') return 'Use at a table';
  if (x?.kind === 'avatar') return 'Wear it — it shows at every table';
  if (x?.kind === 'furniture') return 'Put it in My House';
  if (x?.kind === 'absurd') return 'Display in My House';
  if (x?.slot === 'part') return 'Evolved bugs only · fitted at the Bug Center or Barn Gear tab';
  if (x?.slot === 'toy') return 'Out in one bug\'s stall · Barn Gear tab';
  if (x?.slot === 'gear' || x?.slot === 'defense') return 'Worn in bug fights · Barn Gear tab';
  if (x?.gym) return 'Goes on a bug at the Bug Gym';
  if (x?.kind === 'bug') return 'Worn by a bug · Barn Gear tab';
  return '';
}

function publicItem(x, count, extra = {}) {
  return {
    id: x.id,
    name: x.name,
    count,
    emoji: x.emoji || null,
    art: x.art || null,
    pix: x.pix || null,
    gpix: x.gpix || null,
    desc: x.desc || '',
    used: extra.used || usedFor(x),
    group: extra.group || groupOf(x),
    kind: x.kind || null,
    cat: x.cat || null,
    adult: !!x.adult,
    source: extra.source || 'shop',
    worn: !!extra.worn,
    wornBy: extra.wornBy || null,
    ...(extra.daysLeft != null ? { daysLeft: extra.daysLeft } : {}),
    ...(x.use ? { use: x.use } : {}),
    ...(x.food ? { food: x.food } : {}),
    ...(x.heal ? { heal: x.heal } : {}),
    ...(x.hp ? { hp: x.hp } : {}),
    ...(x.days ? { days: x.days } : {}),
  };
}

/** Up to three highlights for the account menu: smokes and jars first. */
export function previewOf(items) {
  const prefer = (it) => (it.id === BUMMED.id || it.kind === 'tobacco' ? 0 : it.use === 'jar' ? 1 : it.kind === 'mine' ? 2 : 3);
  return [...items].sort((a, b) => prefer(a) - prefer(b) || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 3)
    .map((it) => ({ id: it.id, name: it.name, count: it.count, emoji: it.emoji }));
}

export class Briefcase {
  constructor({ shop, npcs, barn, now = () => Date.now() }) {
    this.shop = shop; this.npcs = npcs; this.barn = barn; this.now = now;
  }

  /** Signed-in player's own items only. Read-only: does not save shop, npcs or barn. */
  view(p) {
    if (!p?.id) return emptyView();
    const pid = p.id;
    const iv = this.shop.doc.inv[pid] || { own: {}, eq: {}, bugEq: {} };
    if (this.shop.doc.inv[pid] && this.shop.settleJar) this.shop.settleJar(pid);
    const own = (this.shop.doc.inv[pid] || iv).own || {};
    const worn = this.shop.worn?.(pid) || {};
    const wear = this.shop.wearOf?.(pid) || {};
    const items = [];

    for (const [id, n] of Object.entries(own)) {
      const count = Number(n) || 0;
      if (count <= 0) continue;
      const x = ITEM[id];
      if (!x) continue;
      const onBugs = Object.entries(worn).filter(([, slots]) => Object.values(slots || {}).includes(id));
      const names = onBugs.map(([bid]) => this.barn?.penOf?.(pid, bid)?.name).filter(Boolean);
      const onYou = Object.values(wear).some((w) => w?.id === id);
      items.push(publicItem(x, count, {
        source: 'shop',
        worn: !!(onYou || names.length),
        wornBy: onYou ? 'On you' : names.length ? `On ${names.join(', ')}` : null,
      }));
    }

    const smokes = this.npcs?.smokes?.(pid) || 0;
    if (smokes > 0) items.push(publicItem(BUMMED, smokes, { source: 'mines' }));

    items.push(...this.gymItems(pid, items));

    items.sort((a, b) => {
      const g = GROUPS.findIndex((x) => x.id === a.group) - GROUPS.findIndex((x) => x.id === b.group);
      return g || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });

    const total = items.reduce((s, it) => s + it.count, 0);
    const groups = GROUPS.map((g) => ({
      ...g,
      count: items.filter((it) => it.group === g.id).reduce((s, it) => s + it.count, 0),
      kinds: items.filter((it) => it.group === g.id).length,
    })).filter((g) => g.kinds > 0);

    const pens = this.pens(pid);
    const creatures = pens.filter((pen) => pen.stage === 'creature' && !pen.farmedAt).map((pen) => ({ id: idOf(pen), name: pen.name }));
    const bugs = creatures.length;

    return { total, kinds: items.length, items, groups, preview: previewOf(items), bugs, creatures, empty: items.length === 0 };
  }

  pens(pid) {
    return [...(this.barn?.bugs?.(pid) || []), ...(this.barn?.farmBugs?.(pid) || [])];
  }

  /** Gym gear lives on the bug, not in the store bag — include whatever is still running. */
  gymItems(pid, already) {
    const have = new Set((already || []).map((it) => it.id));
    const now = this.now();
    const out = [];
    for (const pen of this.pens(pid).filter((p) => p.stage === 'creature')) {
      const on = gearOn(pen.gym, now);
      for (const [gid, left] of Object.entries(on)) {
        const x = ITEM[`gym-${gid}`] || { id: `gym-${gid}`, name: GEAR[gid]?.name || gid, emoji: GEAR[gid]?.emoji, cat: 'gymgear', kind: 'bug', gym: gid };
        // One row per kind; if two bugs wear the same, name both.
        const existing = out.find((it) => it.id === x.id);
        const daysLeft = Math.ceil(left / 86400e3);
        const wornBy = `On ${pen.name}`;
        if (existing) {
          existing.count += 1;
          existing.wornBy = `${existing.wornBy}, ${pen.name}`;
          existing.daysLeft = Math.max(existing.daysLeft || 0, daysLeft);
        } else if (!have.has(x.id)) {
          out.push(publicItem(x, 1, { source: 'gym', worn: true, wornBy, daysLeft, used: 'Bug Gym · active' }));
        }
      }
      const creatine = ITEM['gym-creatine'] || { id: 'gym-creatine', name: 'Creatine', emoji: '🥛', cat: 'gymgear', kind: 'bug', gym: 'creatine' };
      let scoop = null;
      if (pen.gymCreatine) scoop = `Waiting on ${pen.name}'s next workout`;
      else if (pen.gymShort && gymReadyAt(pen.gymLastAt, true) > now) scoop = `On ${pen.name}'s 12 hour clock`;
      if (scoop) {
        const existing = out.find((it) => it.id === 'gym-creatine');
        if (existing) { existing.count += 1; existing.wornBy = `${existing.wornBy}; ${scoop}`; }
        else if (!have.has('gym-creatine')) out.push(publicItem(creatine, 1, { source: 'gym', worn: true, wornBy: scoop, used: 'Bug Gym · creatine' }));
      }
    }
    return out;
  }
}

function emptyView() {
  return { total: 0, kinds: 0, items: [], groups: [], preview: [], bugs: 0, creatures: [], empty: true };
}
