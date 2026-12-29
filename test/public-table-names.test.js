import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PokerService } from '../server/service.js';
import { Store } from '../server/store.js';
import { createApp } from '../server/app.js';
import {
  WEST_WORDS, FANTASY_WORDS, BANNED_TABLE_WORDS, TABLE_NAME_TEMPLATES, MAX_TABLE_NAME_LENGTH,
  MIN_TABLE_NAME_SCORE, scoreTableName, tableNameClashes,
  RECENT_TABLE_NAMES, createTableNameGenerator, sharedTableNameGenerator, hasBannedTableWord, normalizeTableName,
} from '../server/tableNames.js';

const settings = { buyIn: 100, smallBlind: 1, bigBlind: 2, maxPlayers: 3, turnSeconds: 86400 };
let catalogSet;
const isGenerated = (name) => {
  catalogSet ||= new Set(sharedTableNameGenerator().entries().map((e) => e.name));
  return catalogSet.has(name);
};

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-names-'));
  let service = new PokerService({ dataDir: dir });
  const hostId = service.createPlayer('Host').id;
  const viewerId = service.createPlayer('Viewer').id;
  t.after(() => { service.shutdown(); fs.rmSync(dir, { recursive: true, force: true }); });
  const f = {
    dir, hostId, viewerId,
    get service() { return service; },
    get host() { return service.getPlayer(hostId); },
    get viewer() { return service.getPlayer(viewerId); },
    create(extra = {}) {
      f.host.bankroll = 1000000;
      return service.createTable(f.host, { settings, visibility: 'public', ...extra });
    },
    restart(change) {
      service.shutdown();
      if (change) change(new Store(dir));
      service = new PokerService({ dataDir: dir });
    },
  };
  return f;
}

test('generated public names are unique across many tables and use varied templates', () => {
  const g = sharedTableNameGenerator();
  assert.ok(WEST_WORDS.length >= 100);
  assert.ok(FANTASY_WORDS.length >= 100);
  assert.equal(new Set(WEST_WORDS.map((w) => w.word.toLowerCase())).size, WEST_WORDS.length);
  assert.equal(new Set(FANTASY_WORDS.map((w) => w.word.toLowerCase())).size, FANTASY_WORDS.length);
  const west = new Set(WEST_WORDS.map((w) => w.word));
  const fantasy = new Set(FANTASY_WORDS.map((w) => w.word));
  const details = g.detailsFor();
  const live = [];
  for (let i = 0; i < 2000; i++) {
    const name = g.generate({ live, recent: live.slice(-RECENT_TABLE_NAMES), details });
    live.push(name);
    const d = details.get(normalizeTableName(name));
    assert.ok(d, name);
    const words = name.split(/[ ']+/).filter(Boolean);
    assert.deepEqual(words.filter((w) => west.has(w)), [d.west], name);
    assert.deepEqual(words.filter((w) => fantasy.has(w)), [d.fantasy], name);
    assert.ok(name.length <= MAX_TABLE_NAME_LENGTH, name);
  }
  assert.equal(new Set(live.map(normalizeTableName)).size, live.length);
  // The first dozen share neither frontier nor fantasy words.
  const first = live.slice(0, 12).map((n) => details.get(normalizeTableName(n)));
  assert.equal(new Set(first.map((d) => d.west)).size, first.length);
  assert.equal(new Set(first.map((d) => d.fantasy)).size, first.length);
  assert.equal(new Set(g.entries().map((e) => e.template)).size, TABLE_NAME_TEMPLATES.length);
});

test('every possible generated name fits the length cap and contains no banned words', () => {
  const entries = sharedTableNameGenerator().entries();
  assert.ok(entries.length >= 20000);
  for (const w of [...WEST_WORDS, ...FANTASY_WORDS]) {
    if (hasBannedTableWord(w.word)) assert.fail('Banned word in ' + w.word);
  }
  for (const e of entries) assert.ok(e.name.length > 0 && e.name.length <= MAX_TABLE_NAME_LENGTH, e.name);
  assert.equal(MAX_TABLE_NAME_LENGTH, 28);
  for (const w of ['Mordor', 'Hogwarts', 'Gandalf', 'Westeros', 'Sauron', 'Dumbledore', 'Narnia']) {
    assert.ok(BANNED_TABLE_WORDS.includes(w.toLowerCase()));
    assert.ok(hasBannedTableWord('The ' + w + ' of Jerky'));
  }
  assert.equal(hasBannedTableWord('Gandalf’s Jerky'), true);
  assert.equal(hasBannedTableWord('Saddle Prophecy'), false);
});


const westByName = new Map(WEST_WORDS.map((w) => [w.word, w]));
const fantasyByName = new Map(FANTASY_WORDS.map((w) => [w.word, w]));
const lookupWest = (word) => westByName.get(word);
const lookupFantasy = (word) => fantasyByName.get(word);

test('every possible name meets the sound threshold and avoids banned sound clashes', () => {
  const g = sharedTableNameGenerator();
  for (const w of [...WEST_WORDS, ...FANTASY_WORDS]) {
    assert.ok(['singular', 'plural', 'mass', 'adjective'].includes(w.pos), w.word);
    assert.ok(Number.isInteger(w.syllables) && w.syllables > 0, w.word);
    assert.equal(w.stress.length, w.syllables, w.word);
    assert.equal([...w.stress].filter((s) => s === '1').length, 1, w.word);
    assert.equal(w.final, w.phonemes.at(-1), w.word);
  }
  const templates = new Map(TABLE_NAME_TEMPLATES.map((t) => [t.id, t]));
  let harmonic = 0;
  const entries = g.entries();
  for (const e of entries) {
    const w = lookupWest(e.west), f = lookupFantasy(e.fantasy);
    const result = scoreTableName(w, f, e.template);
    if (!result.ok || result.name !== e.name || e.score !== result.score || e.score < MIN_TABLE_NAME_SCORE
      || result.syllables < 3 || result.syllables > 7 || result.clashes.length) {
      assert.fail('Unsuitable name: ' + JSON.stringify({ e, result }));
    }
    // Reconstruct pronunciation independently at the word level for the rendered phrase.
    const tokens = templates.get(e.template).tokens(w, f);
    for (let i = 1; i < tokens.length; i++) {
      const a = tokens[i - 1].final, b = tokens[i].phonemes[0];
      if (['s','z','sh','zh','ch','jh'].includes(a) && ['s','z','sh','zh','ch','jh'].includes(b)) {
        assert.fail('Sibilant clash: ' + e.name);
      }
    }
    for (const token of e.name.split(' ')) {
      if (/(?:s|z|x|sh|ch)'s?$/i.test(token)) assert.fail('Awkward possessive: ' + e.name);
    }
    if (result.alliteration || result.assonance || result.consonance) harmonic++;
  }
  assert.ok(harmonic > entries.length * 0.2, 'a substantial share should echo sounds between the two words');

  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  for (let i = 0; i < 300; i++) {
    const name = g.generate();
    assert.ok(byName.get(name)?.score >= MIN_TABLE_NAME_SCORE, name);
  }
});

test('generated names put nouns and adjectives in compatible grammatical slots', () => {
  const templates = new Map(TABLE_NAME_TEMPLATES.map((t) => [t.id, t]));
  for (const e of sharedTableNameGenerator().entries()) {
    const w = lookupWest(e.west), f = lookupFantasy(e.fantasy);
    const words = e.name.split(' ');
    const fail = (why) => assert.fail(why + ': ' + e.name);
    if (!templates.get(e.template).when(w, f)) fail('Incompatible template');
    if (w.pos === 'adjective') fail('West word must be a noun');

    if (f.pos === 'adjective') {
      const i = words.indexOf(f.word);
      if (words[i + 1] !== w.word || w.pos === 'adjective') fail('Adjective must precede its noun');
      if (w.pos === 'mass' ? i !== 0 : words[i - 1] !== 'The') fail('Incorrect article before adjective');
    } else if (!words.includes(f.word) && !words.includes(f.word + "'s")) fail('Missing fantasy noun');

    for (let i = 0; i < words.length; i++) {
      if (words[i].endsWith("'s")) {
        const base = words[i].slice(0, -2);
        const owner = base === w.word ? w : base === f.word ? f : null;
        if (!owner || owner.kind !== 'being' || owner.pos !== 'singular') fail('Possessive must belong to a singular being');
        if (/[szx]$|sh$|ch$/i.test(base)) fail('Bad possessive spelling');
      }
      if (words[i].toLowerCase() === 'the') {
        const next = words[i + 1];
        if (next === w.word && w.pos === 'mass' && !(e.template === 'titled-pair' && words[i + 2] === f.word)) fail('The before a mass noun');
        if (next === f.word && f.pos === 'mass' && words[i + 2] !== 'of') fail('The before a mass noun');
        if (!next || ['of', 'and', 'in', 'among', 'Fort', 'the'].includes(next)) fail('Article without a noun');
      }
      if (words[i] === 'of') {
        const next = words[i + 1];
        const target = next === w.word ? w : next === f.word ? f : null;
        if (target && target.pos !== 'mass') fail('Countable noun after of needs an article');
        if (target?.pos === 'adjective') fail('Adjective after of');
      }
    }
    if (e.template === 'pair' || e.template === 'titled-pair') {
      if (w.pos === 'plural' || f.pos === 'adjective') fail('Invalid compound noun');
    }
  }

  for (const [west, fantasy, template] of [
    ['Biscuits', 'Labyrinth', 'pair'],
    ['Sarsaparilla', 'Obsidian', 'owner'],
    ['Longjohns', 'Chronicle', 'pair'],
    ['Whiskers', 'Phylactery', 'owner'],
    ['Moose', 'Oracle', 'owner'],
    ['Mule', 'Arcane', 'pair'],
    ['Mule', 'Grimoire', 'enchanted'],
    ['Moonshine', 'Enchantress', 'west-of'],
  ]) {
    const w = lookupWest(west);
    const f = lookupFantasy(fantasy) || { word: fantasy, pos: 'singular', kind: 'thing' };
    assert.equal(scoreTableName(w, f, template).ok, false, west + ' / ' + fantasy);
  }

  // The old sibilant-heavy example and repeated boundary sounds are explicitly rejected.
  const sample = (word, phonemes, possessive = false) => ({
    word, phonemes: phonemes.split(' '), final: phonemes.split(' ').at(-1), source: 'west', possessive,
  });
  const whiskers = { word: 'Whiskers', final: 'z' };
  assert.ok(tableNameClashes([{ ...sample("Whiskers'", 'w ih s k er z', true), original: whiskers },
    sample('Phylactery', 's ah l ae k t er iy s s')]).includes('sibilant possessive'));
  assert.ok(tableNameClashes([sample('Moose', 'm uw s'), sample('Sorcery', 's ao r s er iy')]).includes('sibilant boundary'));
  assert.ok(tableNameClashes([sample('Saloon', 's ah l uw n'), sample('Necromancy', 'n eh k r ah m ae n s iy')]).includes('repeated boundary sound'));

  const plain = scoreTableName(lookupWest('Mule'), lookupFantasy('Oracle'), 'owner');
  const echo = scoreTableName(lookupWest('Mule'), lookupFantasy('Monolith'), 'owner');
  assert.ok(echo.alliteration && !plain.alliteration);
  assert.ok(echo.score > plain.score, JSON.stringify({ plain, echo }));
});

test('names saved by the previous generator remain unchanged after restart', (t) => {
  const f = fixture(t);
  const table = f.create();
  f.restart((store) => {
    const saved = store.getTable(table.code);
    saved.name = 'Biscuits Labyrinth';
    store.saveTable(saved);
    store.saveDoc('public-table-names', { names: [saved.name] });
  });
  assert.equal(f.service.getTable(table.code).name, 'Biscuits Labyrinth');
  assert.notEqual(f.create().name, 'Biscuits Labyrinth');
});

test('collisions are case-insensitive and exhaustion falls back without duplicating live tables', () => {
  const catalog = ['Mule Prophecy', 'Jerky Oracle', 'Spittoon Grimoire'].map((name, i) => ({
    name, template: 'pair', west: ['Mule', 'Jerky', 'Spittoon'][i], fantasy: ['Prophecy', 'Oracle', 'Grimoire'][i],
  }));
  const g = createTableNameGenerator({ catalog, pick: () => 0 });
  assert.equal(g.generate({ live: ['  MULE   PROPHECY '], recent: ['Jerky Oracle'] }), 'Spittoon Grimoire');
  assert.equal(g.generate({ live: ['Mule Prophecy'], recent: ['Spittoon Grimoire', 'Jerky Oracle'] }), 'Spittoon Grimoire');
  assert.equal(g.generate({ live: ['Mule Prophecy'], recent: ['Jerky Oracle', 'Spittoon Grimoire'] }), 'Jerky Oracle');
  const all = catalog.map((e) => e.name);
  assert.equal(g.generate({ live: all }), 'Mule Prophecy 2');
  assert.equal(g.generate({ live: [...all, 'Mule Prophecy 2'] }), 'Mule Prophecy 3');
  const long = createTableNameGenerator({ catalog: [{ name: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ12', template: 'pair' }], pick: () => 0 });
  const n = long.generate({ live: ['ABCDEFGHIJKLMNOPQRSTUVWXYZ12'] });
  assert.ok(n.length <= 28);
  assert.notEqual(n, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ12');
  assert.equal(createTableNameGenerator({ catalog: [] }).generate(), 'Mule Prophecy 2');
});

test('server stores one generated name for everyone and remembers recent names across restarts', (t) => {
  const f = fixture(t);
  const created = [];
  for (let i = 0; i < 12; i++) created.push(f.create(i % 2 ? { name: '' } : {}));
  assert.equal(new Set(created.map((x) => x.name)).size, created.length);
  for (const x of created) {
    assert.ok(isGenerated(x.name), x.name);
    assert.equal(new Store(f.dir).getTable(x.code).name, x.name);
    assert.equal(f.service.view(x.code, f.host).name, x.name);
    assert.equal(f.service.view(x.code, f.viewer).name, x.name);
    assert.equal(f.service.publicTables(f.viewer).find((r) => r.code === x.code).name, x.name);
    assert.equal(f.service.tablesFor(f.host).find((r) => r.code === x.code).name, x.name);
  }
  const blank = f.create({ name: '   ' });
  assert.ok(isGenerated(blank.name));
  created.push(blank);

  for (const x of created) f.service.close(x.code, f.host);
  const names = created.map((x) => x.name);
  f.restart();
  assert.deepEqual(f.service.tableNames.load(), names);
  for (let i = 0; i < 5; i++) {
    const x = f.create();
    assert.ok(!names.includes(x.name));
  }
  assert.equal(f.service.getTable(created[0].code).name, created[0].name);

  // Missing or corrupt cosmetic history is rebuilt from saved tables without changing them.
  const open = f.create();
  const log = t.mock.method(console, 'error', () => {});
  f.restart(() => fs.writeFileSync(path.join(f.dir, 'public-table-names.json'), '{broken'));
  const restored = f.service.tableNames.load();
  assert.equal(log.mock.callCount(), 1);
  log.mock.restore();
  assert.equal(f.service.getTable(open.code).name, open.name);
  assert.ok(restored.includes(open.name));
});

test('private, practice and player-named tables keep their names', (t) => {
  const f = fixture(t);
  const priv = f.create({ visibility: 'private' });
  const defaultPriv = f.service.createTable(f.host, { settings });
  const namedPriv = f.create({ visibility: 'private', name: 'Friday Friends' });
  const named = f.create({ name: 'My Own Prophecy' });
  const duplicate = f.create({ name: 'My Own Prophecy' });
  const bot = f.create({ visibility: 'private', bots: { count: 1 } });
  assert.equal(priv.name, 'Poker night');
  assert.equal(defaultPriv.name, 'Poker night');
  assert.equal(defaultPriv.visibility, 'private');
  assert.equal(namedPriv.name, 'Friday Friends');
  assert.equal(named.name, 'My Own Prophecy');
  assert.equal(duplicate.name, 'My Own Prophecy');
  assert.equal(bot.name, 'Bot practice');
  for (const x of [priv, defaultPriv, namedPriv, named, duplicate, bot]) assert.equal(x.generatedName, undefined);
  assert.equal(fs.existsSync(path.join(f.dir, 'public-table-names.json')), false);

  f.service.makePublic(namedPriv.code, f.host);
  assert.equal(f.service.getTable(namedPriv.code).name, 'Friday Friends');
  f.restart();
  for (const x of [priv, defaultPriv, namedPriv, named, duplicate, bot]) assert.equal(f.service.getTable(x.code).name, x.name);
});

test('existing saved tables keep their names; only missing public names are filled once', (t) => {
  const f = fixture(t);
  const existing = f.create({ name: 'Poker night' });
  const missing = f.create({ name: 'Temporary' });
  const closed = f.create({ name: 'Closed' });
  const legacy = f.create({ visibility: 'private', name: 'Legacy' });
  const savedPublic = f.create();
  f.service.close(closed.code, f.host);

  f.restart((store) => {
    for (const x of [missing, closed, legacy]) {
      const table = store.getTable(x.code);
      delete table.name;
      if (x === legacy) delete table.visibility;
      store.saveTable(table);
    }
  });
  assert.equal(f.service.getTable(existing.code).name, 'Poker night');
  assert.equal(f.service.getTable(savedPublic.code).name, savedPublic.name);
  const filled = f.service.getTable(missing.code);
  assert.ok(isGenerated(filled.name));
  assert.notEqual(filled.name, savedPublic.name);
  assert.deepEqual(filled.ledger, missing.ledger);
  assert.equal(f.service.getTable(closed.code).name, undefined);
  assert.equal(f.service.getTable(legacy.code).name, undefined);
  f.restart();
  assert.equal(f.service.getTable(missing.code).name, filled.name);
});

test('failed public creation does not use up a generated name or charge the player', (t) => {
  const f = fixture(t);
  f.host.bankroll = 0;
  assert.throws(() => f.service.createTable(f.host, { settings, visibility: 'public' }));
  assert.equal(f.host.bankroll, 0);
  assert.equal(f.service.store.allTables().filter((x) => x.generatedName).length, 0);
  assert.equal(fs.existsSync(path.join(f.dir, 'public-table-names.json')), false);
});

test('HTTP creation and concurrent public requests return the stored generated names', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-names-http-'));
  const { app, service, shutdown } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    assert.equal(res.status, 200);
    return res.json();
  };
  const players = [];
  for (let i = 0; i < 4; i++) players.push(await call('POST', '/players', { name: 'Player' + i }));
  const made = await Promise.all(players.map((p) => call('POST', '/tables', { visibility: 'public', name: '', settings }, p.token)));
  const names = [];
  for (const x of made) {
    const a = await call('GET', '/tables/' + x.code, null, players[0].token);
    const b = await call('GET', '/tables/' + x.code, null, players[1].token);
    assert.equal(a.name, b.name);
    assert.ok(isGenerated(a.name));
    assert.equal(service.store.getTable(x.code).name, a.name);
    names.push(a.name);
  }
  assert.equal(new Set(names).size, names.length);
});
