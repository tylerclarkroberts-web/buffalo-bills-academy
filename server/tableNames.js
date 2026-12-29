// Absurd names for public Hold'em tables: one frontier word and one dead-serious fantasy word.
import crypto from 'node:crypto';
import { WEST_WORD_DATA, FANTASY_WORD_DATA } from './tableNameWords.js';

export const MAX_TABLE_NAME_LENGTH = 28;
export const RECENT_TABLE_NAMES = 200;
export const MIN_TABLE_NAME_SCORE = 70;
const HISTORY_DOC = 'public-table-names';

const VOWELS = new Set(['aa','ae','ah','ao','aw','ay','eh','er','ey','ih','iy','ow','oy','uh','uw']);
const SIBILANTS = new Set(['s','z','sh','zh','ch','jh']);
const VOICELESS = new Set(['p','t','k','f','th','s','sh','ch']);
const isVowel = (p) => VOWELS.has(p);

const parse = (data) => Object.entries(data).map(([word, value]) => {
  const [pos, kind, n, stress, initial, final, vowel, phonemes] = value.split('|');
  return { word, pos, kind, syllables: Number(n), stress, initial, final, vowel, phonemes: phonemes.split(' ') };
});
export const WEST_WORDS = parse(WEST_WORD_DATA);
export const FANTASY_WORDS = parse(FANTASY_WORD_DATA);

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

const noun = (w) => w.pos !== 'adjective';
const singular = (w) => w.pos === 'singular';
const hasSibilantEnding = (w) => SIBILANTS.has(w.final) || /(?:s|z|x|sh|ch)$/i.test(w.word);
const possessive = (w) => w.word + "'s";

const FUNCTION_WORDS = {
  the: { word: 'the', pos: 'article', syllables: 1, stress: '0', initial: 'dh', final: 'ah', phonemes: ['dh','ah'] },
  The: { word: 'The', pos: 'article', syllables: 1, stress: '0', initial: 'dh', final: 'ah', phonemes: ['dh','ah'] },
  of: { word: 'of', pos: 'preposition', syllables: 1, stress: '0', initial: 'vowel', final: 'v', phonemes: ['ah','v'] },
  among: { word: 'among', pos: 'preposition', syllables: 2, stress: '00', initial: 'vowel', final: 'ng', phonemes: ['ah','m','ah','ng'] },
  in: { word: 'in', pos: 'preposition', syllables: 1, stress: '0', initial: 'vowel', final: 'n', phonemes: ['ih','n'] },
  and: { word: 'and', pos: 'conjunction', syllables: 1, stress: '0', initial: 'vowel', final: 'n', phonemes: ['ah','n'] },
  Fort: { word: 'Fort', pos: 'noun', syllables: 1, stress: '1', initial: 'f', final: 't', phonemes: ['f','ao','r','t'] },
};

/** Definite article for countable nouns; none before generic mass nouns. */
function determiner(w) {
  // Countable nouns, singular or plural, name a specific thing in these titles.
  if (w.pos === 'singular' || w.pos === 'plural') return [FUNCTION_WORDS.the];
  return [];
}

const { the } = FUNCTION_WORDS;
const The = FUNCTION_WORDS.The;
const of = FUNCTION_WORDS.of;
const and = FUNCTION_WORDS.and;
const among = FUNCTION_WORDS.among;
const inside = FUNCTION_WORDS.in;
const fort = FUNCTION_WORDS.Fort;

// Tokens carry their source so each slot can be checked independently of the rendered text.
const tokenCache = new WeakMap();
function wordToken(w, source, own = false) {
  let cached = tokenCache.get(w);
  if (!cached) { cached = {}; tokenCache.set(w, cached); }
  const key = own ? 'own' : 'plain';
  if (!cached[key]) {
    if (own) {
      const final = VOICELESS.has(w.final) ? 's' : 'z';
      cached[key] = { ...w, word: possessive(w), phonemes: [...w.phonemes, final], final, source, original: w, possessive: true };
    } else cached[key] = { ...w, source, original: w };
  }
  return cached[key];
}
const W = (w, own = false) => wordToken(w, 'west', own);
const F = (f, own = false) => wordToken(f, 'fantasy', own);

// Each template takes exactly one West element and one fantasy element.
export const TABLE_NAME_TEMPLATES = [
  { id: 'pair', weight: 5,
    when: (w, f) => ['singular','mass'].includes(w.pos) && noun(f) && !(w.kind === 'being' && f.kind === 'being'),
    tokens: (w, f) => [W(w), F(f)] },
  { id: 'owner', weight: 3,
    when: (w, f) => w.kind === 'being' && singular(w) && !hasSibilantEnding(w) && noun(f) && f.kind !== 'being',
    tokens: (w, f) => [W(w, true), F(f)] },
  { id: 'the-of', weight: 4,
    when: (w, f) => noun(w) && noun(f) && singular(f),
    tokens: (w, f) => [The, F(f), of, ...determiner(w), W(w)] },
  { id: 'of', weight: 2,
    when: (w, f) => noun(w) && f.pos === 'mass',
    tokens: (w, f) => [F(f), of, ...determiner(w), W(w)] },
  { id: 'west-of', weight: 2,
    when: (w, f) => singular(w) && f.pos === 'mass',
    tokens: (w, f) => [The, W(w), of, F(f)] },
  { id: 'fort', weight: 1,
    when: (w, f) => noun(w) && w.pos !== 'plural' && noun(f) && singular(f),
    tokens: (w, f) => [The, F(f), of, fort, W(w)] },
  { id: 'enchanted', weight: 4,
    when: (w, f) => f.pos === 'adjective' && noun(w),
    tokens: (w, f) => w.pos === 'mass' ? [F(f), W(w)] : [The, F(f), W(w)] },
  { id: 'fantasy-owner', weight: 3,
    when: (w, f) => f.kind === 'being' && !hasSibilantEnding(f) && noun(w) && w.kind !== 'being',
    tokens: (w, f) => [F(f, true), W(w)] },
  { id: 'masses', weight: 2,
    when: (w, f) => w.pos === 'mass' && f.pos === 'mass',
    tokens: (w, f) => [W(w), and, F(f)] },
  { id: 'the-mass-of', weight: 1,
    when: (w, f) => noun(w) && f.pos === 'mass',
    tokens: (w, f) => [The, F(f), of, ...determiner(w), W(w)] },
  { id: 'among', weight: 1,
    when: (w, f) => w.pos === 'plural' && singular(f),
    tokens: (w, f) => [The, F(f), among, the, W(w)] },
  { id: 'in', weight: 2,
    when: (w, f) => (w.kind === 'place' || ['Saloon','Bunkhouse','Outhouse','Stagecoach','Wagon','Corral','Campfire','Minecart'].includes(w.word)) && noun(f),
    tokens: (w, f) => f.pos === 'mass' ? [F(f), inside, the, W(w)] : [The, F(f), inside, the, W(w)] },
  { id: 'titled-pair', weight: 3,
    when: (w, f) => ['singular','mass'].includes(w.pos) && noun(f) && singular(f) && !(w.kind === 'being' && f.kind === 'being'),
    tokens: (w, f) => [The, W(w), F(f)] },
  { id: 'and', weight: 2,
    when: (w, f) => singular(w) && singular(f) && w.kind !== 'place',
    tokens: (w, f) => [The, W(w), and, the, F(f)] },
];

const TEMPLATE_BY_ID = new Map(TABLE_NAME_TEMPLATES.map((t) => [t.id, t]));
const WEST_BY_NAME = new Map(WEST_WORDS.map((w) => [w.word.toLowerCase(), w]));
const FANTASY_BY_NAME = new Map(FANTASY_WORDS.map((w) => [w.word.toLowerCase(), w]));

const SIMILAR_SOUNDS = new Set(['b:p','p:b','d:t','t:d','g:k','k:g','v:f','f:v']);
function content(t) { return t.source === 'west' || t.source === 'fantasy'; }

/** Sounds that stumble or blur when the name is read aloud. Any clash rejects the name. */
export function tableNameClashes(tokens) {
  const clashes = [];
  let sibilants = 0;
  for (let i = 0; i < tokens.length; i++) {
    const a = tokens[i];
    sibilants += a.phonemes.filter((p) => SIBILANTS.has(p)).length;
    if (a.possessive && hasSibilantEnding(a.original || a)) clashes.push('sibilant possessive');
    if (i === 0) continue;
    const p = tokens[i - 1];
    const end = p.final;
    const start = a.phonemes[0];
    if (end === start) {
      // Repeated vowel sounds at a function word are softer, but two content words still blur.
      if (!isVowel(end) || (content(p) && content(a))) clashes.push('repeated boundary sound');
    }
    if (SIBILANTS.has(end) && SIBILANTS.has(start)) clashes.push('sibilant boundary');
    if ((content(p) || content(a)) && SIMILAR_SOUNDS.has(end + ':' + start)) clashes.push('similar boundary sounds');
  }
  if (sibilants >= 5) clashes.push('sibilant pile-up');
  return clashes.length > 1 ? [...new Set(clashes)] : clashes;
}

export function scoreTableName(w, f, templateId) {
  const template = typeof templateId === 'string' ? TEMPLATE_BY_ID.get(templateId) : templateId;
  if (!template || !template.when(w, f)) return { ok: false, score: 0, clashes: [], reason: 'grammar' };
  const tokens = template.tokens(w, f);
  const name = tokens.map((t) => t.word).join(' ');
  const syllables = tokens.reduce((n, t) => n + t.syllables, 0);
  if (name.length > MAX_TABLE_NAME_LENGTH || syllables < 3 || syllables > 7) {
    return { ok: false, score: 0, name, syllables, clashes: [], reason: 'length' };
  }
  const clashes = tableNameClashes(tokens);
  let score = 60;

  if (syllables === 5 || syllables === 6) score += 8;
  else if (syllables === 4 || syllables === 7) score += 4;
  else if (syllables === 3) score -= 2;

  // Alternating beats: penalize two strong syllables together and long stretches without a beat.
  const rhythm = tokens.flatMap((t) => [...t.stress].map(Number));
  let stressClashes = 0, minorClashes = 0, unstressed = 0, longestWeak = 0;
  for (let i = 0; i < rhythm.length; i++) {
    const s = rhythm[i];
    if (s === 0) { unstressed++; longestWeak = Math.max(longestWeak, unstressed); } else unstressed = 0;
    if (i > 0) {
      const prev = rhythm[i - 1];
      if (prev === 1 && s === 1) stressClashes++;
      else if ((prev === 2 && s === 1) || (prev === 1 && s === 2)) minorClashes++;
    }
  }
  // A single beat together is natural inside an English compound; two or more make the phrase stumble.
  score -= stressClashes === 1 ? 4 : stressClashes * 12;
  score -= minorClashes * 2;
  if (longestWeak >= 3) score -= (longestWeak - 2) * 3;
  if (stressClashes === 0 && longestWeak < 3) score += 5;

  const alliteration = w.initial !== 'vowel' && w.initial === f.initial;
  const assonance = w.vowel === f.vowel;
  const consonance = !isVowel(w.final) && w.final === f.final;
  if (alliteration) score += 10;
  if (assonance) score += 5;
  if (consonance && !assonance) score += 3;
  else if (consonance && assonance && w.final !== f.initial) score += 2; // full rhyme, kept modest

  if (!alliteration && !consonance) {
    const wc = w.phonemes.filter((p) => !isVowel(p));
    const fc = f.phonemes.filter((p) => !isVowel(p));
    if (wc.some((p) => ['l','m','n','r'].includes(p) && fc.includes(p))) score += 2;
  }

  // Smooth boundaries: alternate between consonants and vowels across content words.
  let breaks = 0;
  for (let i = 1; i < tokens.length; i++) {
    const p = tokens[i - 1], a = tokens[i];
    const endV = isVowel(p.final), startV = isVowel(a.phonemes[0]);
    if (endV !== startV) score += 1;
    else if (endV && startV) { if (content(p) && content(a)) { score -= 5; breaks++; } }
    else {
      const lastTwo = p.phonemes.slice(-2), firstTwo = a.phonemes.slice(0, 2);
      const heavyEnd = lastTwo.length === 2 && lastTwo.every((x) => !isVowel(x));
      const heavyStart = firstTwo.length === 2 && firstTwo.every((x) => !isVowel(x));
      if (heavyEnd && heavyStart) { score -= 8; breaks++; }
      else if (heavyEnd || heavyStart) score -= 2;
    }
  }

  const sib = tokens.reduce((n, t) => n + t.phonemes.filter((p) => SIBILANTS.has(p)).length, 0);
  if (sib === 4) score -= 5;

  // A repeated syllable across the two words sounds clumsy.
  if (w.word.toLowerCase().slice(-3) === f.word.toLowerCase().slice(0, 3) || w.word === f.word) score -= 12;

  const tooLong = name.length > MAX_TABLE_NAME_LENGTH;
  const metrical = syllables >= 3 && syllables <= 7 && stressClashes <= 1 && longestWeak < 4;
  const ok = !tooLong && metrical && clashes.length === 0 && breaks === 0 && score >= MIN_TABLE_NAME_SCORE;
  return { ok, score, name, syllables, clashes, alliteration, assonance, consonance };
}

export function normalizeTableName(name) {
  return typeof name === 'string' ? name.normalize('NFKC').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

const cryptoPick = (n) => crypto.randomInt(n);

/** Builds a generator. `pick(n)` returns an integer in [0, n). Only names that pass grammar and sound checks enter it. */
export function createTableNameGenerator({ catalog = null, pick = cryptoPick } = {}) {
  let all = catalog;
  let byTemplate = null;
  let detailMap = null;

  function entries() {
    if (!all) {
      all = [];
      const bannedWords = new Set([...WEST_WORDS, ...FANTASY_WORDS].map((x) => x.word).filter(hasBannedTableWord));
      const seen = new Set();
      for (const template of TABLE_NAME_TEMPLATES) {
        for (const w of WEST_WORDS) {
          if (bannedWords.has(w.word)) continue;
          for (const f of FANTASY_WORDS) {
            if (bannedWords.has(f.word) || !template.when(w, f)) continue;
            const syllables = w.syllables + f.syllables;
            if (syllables > 7 || w.word.length + f.word.length + 1 > MAX_TABLE_NAME_LENGTH) continue;
            const result = scoreTableName(w, f, template);
            if (!result.ok) continue;
            const key = normalizeTableName(result.name);
            if (seen.has(key)) continue;
            seen.add(key);
            all.push({ name: result.name, template: template.id, west: w.word, fantasy: f.word, score: result.score });
          }
        }
      }
      // Drop vocabulary that only rarely produces a good name.
      const westCount = new Map(), fantasyCount = new Map();
      for (const e of all) {
        westCount.set(e.west, (westCount.get(e.west) || 0) + 1);
        fantasyCount.set(e.fantasy, (fantasyCount.get(e.fantasy) || 0) + 1);
      }
      all = all.filter((e) => westCount.get(e.west) >= 15 && fantasyCount.get(e.fantasy) >= 15);
    }
    return all;
  }

  function generate({ live = [], recent = [], details = new Map() } = {}) {
    const pool = entries();
    if (!byTemplate) {
      byTemplate = new Map();
      for (const e of pool) {
        if (!byTemplate.has(e.template)) byTemplate.set(e.template, []);
        byTemplate.get(e.template).push(e);
      }
    }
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

    const templates = TABLE_NAME_TEMPLATES.filter((t) => byTemplate.get(t.id)?.length);
    const totalWeight = templates.reduce((n, t) => n + t.weight, 0);
    const one = (list) => list[pick(list.length)];
    const sample = () => {
      if (!totalWeight) return one(pool);
      let r = pick(totalWeight);
      let list = byTemplate.get(templates[templates.length - 1].id);
      for (const t of templates) {
        if (r < t.weight) { list = byTemplate.get(t.id); break; }
        r -= t.weight;
      }
      // Between two acceptable names, usually prefer the one with more musical overlap.
      const a = one(list), b = one(list);
      if (catalog) return a;
      return (b.score || 0) > (a.score || 0) && pick(3) !== 0 ? b : a;
    };

    let best = null, bestScore = Infinity;
    if (pool.length) {
      for (let i = 0; i < 80; i++) {
        const e = sample();
        const key = normalizeTableName(e.name);
        if (used.has(key) || recentKeys.has(key)) continue;
        const score = (westScore.get(e.west) || 0) + (fantasyScore.get(e.fantasy) || 0);
        if (score === 0) return e.name;
        if (score < bestScore) { best = e; bestScore = score; }
      }
      if (best) return best.name;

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

    // Every base name is live (or the catalog is empty): retain uniqueness with a numeric suffix.
    const base = pool.length ? pool[pick(pool.length)].name : 'Mule Prophecy';
    for (let n = 2; ; n++) {
      const suffix = ' ' + n;
      const candidate = base.slice(0, MAX_TABLE_NAME_LENGTH - suffix.length).trimEnd() + suffix;
      if (!used.has(normalizeTableName(candidate)) && !recentKeys.has(normalizeTableName(candidate))) return candidate;
    }
  }

  // Recover the two source words from a stored name, including names saved by the previous generator.
  const details = new Map();
  const wordDetails = {
    get(key) {
      if (details.has(key)) return details.get(key);
      const tokens = key.split(/[ '\-]+/).filter(Boolean);
      const west = tokens.map((t) => WEST_BY_NAME.get(t)).find(Boolean);
      const fantasy = tokens.map((t) => FANTASY_BY_NAME.get(t)).find(Boolean);
      const d = west && fantasy ? { west: west.word, fantasy: fantasy.word }
        : (catalog ? entries().find((e) => normalizeTableName(e.name) === key) : undefined);
      if (details.size > 2000) details.clear();
      details.set(key, d);
      return d;
    },
  };
  return { generate, entries, detailsFor: () => wordDetails };
}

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
