// Absurd names for public Hold'em tables: one frontier word and one dead-serious fantasy word.
import crypto from 'node:crypto';

export const MAX_TABLE_NAME_LENGTH = 28;
export const RECENT_TABLE_NAMES = 200;
const HISTORY_DOC = 'public-table-names';

// West: t = thing, c = person or animal, m = mass noun, x = plural, p = place.
// Fantasy: f = noun, a = adjective.
const parse = (groups) => Object.entries(groups).flatMap(([kind, words]) =>
  words.trim().split(/\s+/).map((word) => ({ word, kind })));

export const WEST_WORDS = parse({
  t: 'Spittoon Tumbleweed Stetson Lasso Saddle Bridle Stirrup Horseshoe Bandana Bolo Bunkhouse Outhouse Chuckwagon Stagecoach Cowbell Cowpie Trapline Hoecake Canteen Bedroll Snowshoe Canoe Pelt Snare Flintlock Tinderbox Campfire Lariat Pickaxe Nugget Sagebrush Cactus Yucca Sluice Locomotive Conestoga Harmonica Banjo Jug Washbasin Washboard Skillet Moustache Toothpick Bootjack Hoedown Rodeo Stampede Roundup Showdown Rendezvous Minecart Dynamite Holster Trough Telegraph Windmill Corral Saloon Fiddle Buckle Knapsack Pannier Cinch Hackamore Pocketwatch Pitchfork Haystack',
  c: 'Mule Muleskinner Trapper Prospector Cowpoke Wrangler Rustler Sheriff Deputy Marshal Outlaw Gunslinger Drifter Mountaineer Muleteer Bartender Gambler Tenderfoot Greenhorn Roughneck Blacksmith Cattleman Teamster Sidewinder Wolverine Grizzly Coyote Jackrabbit Gopher Moose Elk Marmot Bison Longhorn Bronco Mustang Donkey Ox Vulture Armadillo Mink Otter Porcupine Badger Sodbuster',
  m: 'Sarsaparilla Buckshot Jerky Whittling Moonshine Sourdough Hardtack Pemmican Grub Fringe Buckskin Rawhide Tallow Lard Sawdust Molasses Gravy Hooch Flint Sulphur Biltong Tinder',
  x: 'Spurs Chaps Saddlebags Whiskers Longjohns Suspenders Beans Biscuits Cattle Reins Grits',
  p: 'Gulch Mesa Arroyo Canyon Badlands Prairie Jailhouse Homestead Outpost Bluff',
});

export const FANTASY_WORDS = parse({
  f: 'Grimoire Prophecy Necromancy Oracle Sigil Wyrm Citadel Lament Covenant Reliquary Oath Edict Throne Rune Abyss Aether Alchemy Ascension Augury Basilisk Behemoth Cataclysm Chronicle Codex Consecration Coronation Crown Crypt Curse Destiny Divination Dominion Dragon Druid Dynasty Eclipse Elegy Empyrean Enchantment Enigma Epiphany Eternity Exorcism Fate Fellowship Gauntlet Golem Gryphon Harbinger Heirloom Herald Hex Immortality Incantation Inheritance Invocation Juggernaut Kingdom Labyrinth Legacy Leviathan Lich Lore Magister Mandate Manticore Monarch Monolith Necropolis Nemesis Oblivion Obsidian Omen Paladin Pantheon Paragon Phoenix Phylactery Quest Realm Requiem Revelation Ritual Runestone Saga Sanctum Scepter Scrying Sentinel Seraph Sorcery Sovereign Spell Sphinx Starfall Summoning Supplicant Talisman Temple Testament Titan Transcendence Tribunal Truth Vault Vision Void Warlock Wraith Zephyr Archmage Archon Doom Genesis Glyph Hymn Illumination Lorekeeper Myth Sanctity Sorceress Spectre Twilight Wizardry Yearning Ascetic Ballad Benediction Blight Conjuration Council Crusade',
  a: 'Arcane Accursed Ancient Ascendant Astral Cursed Divine Eldritch Ethereal Eternal Exalted Forbidden Forsaken Hallowed Immortal Infernal Mythic Primeval Prophetic Radiant Sacred Spectral Undying Unbroken',
});

export const BANNED_TABLE_WORDS = [
  // Franchises, trademarked names and fictional characters
  'mordor', 'hogwarts', 'gandalf', 'westeros', 'sauron', 'dumbledore', 'narnia', 'frodo', 'hobbit', 'middle-earth',
  'gondor', 'rivendell', 'shire', 'smaug', 'gollum', 'aragorn', 'legolas', 'mithril', 'voldemort', 'harry', 'potter',
  'gryffindor', 'slytherin', 'aslan', 'targaryen', 'lannister', 'stark', 'winterfell', "night's",
  'geralt', 'witcher', 'hyrule', 'zelda', 'ganon', 'link', 'avengers', 'thor', 'jedi', 'star',
  'dungeons', 'faerun', 'faerûn', 'warcraft', 'azeroth', 'lolth', 'eragon', 'tamriel', 'skyrim', 'elden',
  'peacemaker', 'colt', 'winchester', 'disney', 'pokemon',
  // Real people and offensive or suggestive language
  'buffalo bill', 'crockett', 'earp', 'doc holliday', 'billy', 'bonnie', 'custer', 'geronimo', 'lincoln',
  'squaw', 'indian', 'indians', 'redskin', 'savage', 'papoose', 'tomahawk', 'scalp', 'scalping', 'wigwam', 'teepee',
  'tipi', 'powwow', 'chief', 'brave', 'firewater', 'coon', 'coonskin', 'gypsy', 'negro', 'nigger', 'nigga',
  'slave', 'slavery', 'lynch', 'lynching', 'noose', 'confederate', 'rebel yell', 'hobo', 'chink', 'spic', 'kike',
  'gook', 'wetback', 'nazi', 'hitler', 'beaver', 'slut', 'whore', 'hooker', 'brothel', 'sex', 'sexy', 'porn',
  'nude', 'cock', 'dick', 'penis', 'pussy', 'tits', 'boob', 'cum', 'ass', 'jackass', 'shit', 'fuck', 'bitch',
  'cunt', 'fag', 'retard', 'bastard', 'damn', 'hell', 'piss', 'fart',
];

export function hasBannedTableWord(name) {
  const text = String(name || '').toLowerCase().replace(/[’]/g, "'");
  const padded = ' ' + text.split(/[^a-z0-9û'-]+|'/).filter(Boolean).join(' ') + ' ';
  return BANNED_TABLE_WORDS.some((w) => padded.includes(' ' + w.split(/[^a-z0-9û-]+/).filter(Boolean).join(' ') + ' '));
}

const ADJECTIVES = ['Lost', 'Last', 'Dire', 'Grim', 'Dark', 'Solemn'];
const definite = (w) => ['t', 'c', 'p'].includes(w.kind);
const plain = (w) => (definite(w) ? 'the ' + w.word : w.word);
const possessive = (w) => (w.kind === 'x' ? w.word + "'" : w.word + "'s");

// Each template takes exactly one West element and one fantasy element.
export const TABLE_NAME_TEMPLATES = [
  { id: 'pair', weight: 5, fantasy: 'f', make: (w, f) => w.word + ' ' + f },
  { id: 'owner', weight: 3, fantasy: 'f', when: (w) => w.kind === 'c', make: (w, f) => possessive(w) + ' ' + f },
  { id: 'the-of', weight: 3, fantasy: 'f', make: (w, f) => 'The ' + f + ' of ' + plain(w) },
  { id: 'of-the', weight: 4, fantasy: 'f', when: definite, make: (w, f) => f + ' of ' + plain(w) },
  { id: 'object-owner', weight: 2, fantasy: 'f', when: (w) => w.kind !== 'c', make: (w, f) => possessive(w) + ' ' + f },
  { id: 'fort', weight: 2, fantasy: 'f', make: (w, f, adj) => 'The ' + adj + ' ' + f + ' of Fort ' + w.word },
  { id: 'fort-short', weight: 1, fantasy: 'f', make: (w, f) => 'The ' + f + ' of Fort ' + w.word },
  { id: 'enchanted', weight: 4, fantasy: 'a', make: (w, f) => 'The ' + f + ' ' + w.word },
  { id: 'fantasy-owner', weight: 2, fantasy: 'f', make: (w, f) => f + "'s " + w.word },
];

const FANTASY_OWNERS = new Set(['Oracle','Wyrm','Basilisk','Behemoth','Dragon','Druid','Golem','Gryphon','Harbinger','Herald','Leviathan','Lich','Magister','Manticore','Monarch','Paladin','Phoenix','Sentinel','Seraph','Sovereign','Sphinx','Titan','Warlock','Wraith','Archmage','Archon','Sorceress','Spectre','Ascetic','Lorekeeper','Juggernaut','Supplicant']);

export function normalizeTableName(name) {
  return typeof name === 'string' ? name.normalize('NFKC').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

const cryptoPick = (n) => crypto.randomInt(n);

/** Builds a generator. `pick(n)` returns an integer in [0, n). The catalog is built lazily, once. */
export function createTableNameGenerator({ catalog = null, pick = cryptoPick } = {}) {
  let all = catalog;
  let byTemplate = null;

  function entries() {
    if (!all) {
      all = [];
      const bannedWords = new Set([...WEST_WORDS, ...FANTASY_WORDS].map((x) => x.word).filter(hasBannedTableWord));
      const seen = new Set();
      const add = (name, template, w, f) => {
        const key = normalizeTableName(name);
        if (name.length > MAX_TABLE_NAME_LENGTH || seen.has(key)) return;
        seen.add(key);
        all.push({ name, template: template.id, west: w.word, fantasy: f.word });
      };
      for (const template of TABLE_NAME_TEMPLATES) {
        for (const w of WEST_WORDS) {
          if (template.when && !template.when(w)) continue;
          if (bannedWords.has(w.word)) continue;
          for (const f of FANTASY_WORDS) {
            if (f.kind !== template.fantasy || bannedWords.has(f.word)) continue;
            if (template.id === 'fantasy-owner' && !FANTASY_OWNERS.has(f.word)) continue;
            const adjectives = template.id === 'fort' ? ADJECTIVES : [''];
            for (const adj of adjectives) add(template.make(w, f.word, adj), template, w, f);
          }
        }
      }
    }
    return all;
  }

  function generate({ live = [], recent = [], details = new Map() } = {}) {
    const used = new Set([...live].map(normalizeTableName).filter(Boolean));
    const recentKeys = new Set(recent.map(normalizeTableName).filter(Boolean));

    // Favour different words, not just different full names, among tables that are live or very recent.
    const westScore = new Map(), fantasyScore = new Map();
    const note = (d, amount) => {
      if (!d) return;
      westScore.set(d.west, (westScore.get(d.west) || 0) + amount);
      fantasyScore.set(d.fantasy, (fantasyScore.get(d.fantasy) || 0) + amount);
    };
    for (const e of recent.slice(-20)) note(details.get(normalizeTableName(e)), 1);
    for (const e of live) note(details.get(normalizeTableName(e)), 2);

    const one = (list) => list[pick(list.length)];
    const templates = catalog ? TABLE_NAME_TEMPLATES.filter((t) => catalog.some((e) => e.template === t.id)) : TABLE_NAME_TEMPLATES;
    const totalWeight = templates.reduce((n, t) => n + t.weight, 0);
    if (catalog && !byTemplate) {
      byTemplate = new Map();
      for (const e of catalog) {
        if (!byTemplate.has(e.template)) byTemplate.set(e.template, []);
        byTemplate.get(e.template).push(e);
      }
    }
    const sample = () => {
      if (!totalWeight) return catalog?.length ? one(catalog) : null;
      let r = pick(totalWeight);
      let t = templates[templates.length - 1];
      for (const candidate of templates) {
        if (r < candidate.weight) { t = candidate; break; }
        r -= candidate.weight;
      }
      if (catalog) return one(byTemplate.get(t.id));
      const w = one(WEST_BY_TEMPLATE.get(t.id));
      const f = one(FANTASY_BY_TEMPLATE.get(t.id));
      const name = t.make(w, f.word, one(ADJECTIVES));
      if (name.length > MAX_TABLE_NAME_LENGTH || hasBannedTableWord(name)) return null;
      return { name, template: t.id, west: w.word, fantasy: f.word };
    };

    let best = null, bestScore = Infinity;
    if (!catalog || catalog.length) {
      for (let i = 0; i < 200; i++) {
        const e = sample();
        if (!e) continue;
        const key = normalizeTableName(e.name);
        if (used.has(key) || recentKeys.has(key)) continue;
        const score = (westScore.get(e.west) || 0) + (fantasyScore.get(e.fantasy) || 0);
        if (score === 0) return e.name;
        if (score < bestScore) { best = e; bestScore = score; }
        if (i >= 39 && best) return best.name;
      }
      if (best) return best.name;
    }

    // Rare exhaustion paths: build the full catalog only when random sampling finds nothing.
    const pool = entries();
    if (pool.length) {
      const free = pool.filter((e) => {
        const key = normalizeTableName(e.name);
        return !used.has(key) && !recentKeys.has(key);
      });
      if (free.length) return free[pick(free.length)].name;

      // Everything not live was used recently: reuse the least recent name that no live table has.
      const reusable = pool.filter((e) => !used.has(normalizeTableName(e.name)));
      if (reusable.length) {
        const ages = new Map(recent.map((n, i) => [normalizeTableName(n), i]));
        let oldest = [], age = Infinity;
        for (const e of reusable) {
          const a = ages.get(normalizeTableName(e.name)) ?? -1;
          if (a < age) { age = a; oldest = [e]; } else if (a === age) oldest.push(e);
        }
        return oldest[pick(oldest.length)].name;
      }
    }

    // Every base name is live (or the catalog is empty): add a numeric suffix and stay unique.
    const base = pool.length ? pool[pick(pool.length)].name : 'Mule Prophecy';
    for (let n = 2; ; n++) {
      const suffix = ' ' + n;
      const candidate = base.slice(0, MAX_TABLE_NAME_LENGTH - suffix.length).trimEnd() + suffix;
      if (!used.has(normalizeTableName(candidate)) && !recentKeys.has(normalizeTableName(candidate))) return candidate;
    }
  }

  // Recover the two source words from a stored name without building the catalog.
  const wordDetails = {
    get(key) {
      const tokens = key.split(/[ '\-]+/).filter(Boolean);
      const west = tokens.find((t) => WEST_SET.has(t));
      const fantasy = tokens.find((t) => FANTASY_SET.has(t));
      return west && fantasy ? { west: WEST_SET.get(west), fantasy: FANTASY_SET.get(fantasy) } : (catalog ? entries().find((e) => normalizeTableName(e.name) === key) : undefined);
    },
  };
  return { generate, entries, detailsFor: () => wordDetails };
}

const WEST_SET = new Map(WEST_WORDS.map((w) => [w.word.toLowerCase(), w.word]));
const FANTASY_SET = new Map(FANTASY_WORDS.map((w) => [w.word.toLowerCase(), w.word]));
const WEST_BY_TEMPLATE = new Map(TABLE_NAME_TEMPLATES.map((t) => [t.id, WEST_WORDS.filter((w) => !t.when || t.when(w))]));
const FANTASY_BY_TEMPLATE = new Map(TABLE_NAME_TEMPLATES.map((t) => [t.id,
  FANTASY_WORDS.filter((f) => f.kind === t.fantasy && (t.id !== 'fantasy-owner' || FANTASY_OWNERS.has(f.word)))]));

const shared = createTableNameGenerator();
export function sharedTableNameGenerator() { return shared; }

export const isBlankTableName = (name) => name == null || (typeof name === 'string' && !name.trim());

/** Owns the persisted history. Generation and saving are synchronous, so concurrent requests cannot collide. */
export class TableNames {
  constructor(store, generator = shared) {
    this.store = store;
    this.generator = generator;
    this.history = null;
  }

  load() {
    if (this.history) return this.history;
    let saved = null;
    try { saved = this.store.loadDoc(HISTORY_DOC, null); } catch { /* cosmetic history: rebuild below */ }
    const valid = Array.isArray(saved?.names) ? saved.names.filter((n) => typeof n === 'string' && n) : [];
    const history = valid.slice(-RECENT_TABLE_NAMES);
    const known = new Set(history.map(normalizeTableName));
    // A crash between saving the table and saving the history must not lose that name.
    const generated = this.store.allTables()
      .filter((t) => t && t.generatedName === true && typeof t.name === 'string')
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    for (const t of generated.slice(-RECENT_TABLE_NAMES)) {
      if (!known.has(normalizeTableName(t.name))) {
        history.push(t.name);
        known.add(normalizeTableName(t.name));
      }
    }
    this.history = history.slice(-RECENT_TABLE_NAMES);
    return this.history;
  }

  next(excludeCode = null) {
    const live = this.store.allTables()
      .filter((t) => t && t.status !== 'closed' && t.code !== excludeCode)
      .map((t) => t.name)
      .filter((n) => typeof n === 'string');
    return this.generator.generate({ live, recent: this.load(), details: this.generator.detailsFor() });
  }

  remember(name) {
    const history = this.load();
    history.push(name);
    if (history.length > RECENT_TABLE_NAMES) history.splice(0, history.length - RECENT_TABLE_NAMES);
    try { this.store.saveDoc(HISTORY_DOC, { names: history }); }
    catch (e) { console.error('Could not save table name history:', e.message); }
  }
}
