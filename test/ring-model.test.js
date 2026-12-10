// The ring's start-a-bout flow (client/src/barn/ringModel.js): who is listed, what each side puts up, and why the big
// button is off. Pure data: the server still checks every stake and decides every fight.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { people, grudgeLine, lastTime, rotLine, opponents, incoming, stakeChips, openingStake, cleanStake, termsFor, blocker, pickMine, fightersOf, edgeNote, STAKE_PRESETS } from '../client/src/barn/ringModel.js';
import { riskFor } from '../server/engine/bug-combat.js';

const bug = (id, extra = {}) => ({ id, stage: 'creature', name: `Bug${id}`, species: 'manticora', level: 5, arena: true, arenaLevel: 1, ...extra });
const board = (extra = {}) => ({
  bankroll: 1000, maxStake: 10000, stakeStep: 10, serverNow: 1000, openBout: null,
  stable: { bugs: [bug(1), bug(2, { species: 'phanaeus' })] },
  bouts: [{ id: 'b1', hostId: 'bess', hostName: 'Bess', stake: 50, expiresAt: 5000, fighter: { name: 'Halobates', species: 'halobates', level: 6 }, terms: { 1: { win: 0.4, risk: 33 }, 2: { win: 0.3, risk: 50 } } }],
  roster: [
    { id: 7, ownerId: 'ada', owner: 'Ada', name: 'Lamprima', species: 'lamprima', level: 8, fights: true },
    { id: 8, ownerId: 'ada', owner: 'Ada', name: 'Pyrops', species: 'pyrops', level: 4, fights: true, fainted: true },
    { id: 9, ownerId: 'bess', owner: 'Bess', name: 'Halobates', species: 'halobates', level: 6, fights: true },
    { id: 1, ownerId: 'me', owner: 'Me', name: 'Bug1', species: 'manticora', level: 5, fights: true },
  ],
  challenges: { incoming: [], outgoing: [] },
  ...extra,
});

// What GET /api/barn/odds sends for each of my bugs: its line against every bug it could call out.
const ODDS = { 1: { bug: 1, lines: { 'ada:7': 0.4, 'bess:9': 0.4 } }, 2: { bug: 2, lines: { 'ada:7': 0.25 } } };

test('ring: open bouts come first, a posted bug is listed once, your own bugs never', () => {
  const b = board(), rows = opponents({ b, meId: 'me', mine: b.stable.bugs[0], odds: ODDS[1] });
  assert.deepEqual(rows.map((r) => r.key), ['bout:b1', 'call:ada:7', 'call:ada:8']);
  assert.equal(rows[0].win, 0.4); assert.equal(rows[0].risk, 33);
  assert.equal(rows[1].win, 0.4);
  assert.equal(rows[2].can, false); assert.equal(rows[2].why, 'fainted');
});

test('ring: the line follows the bug you fight with', () => {
  const b = board();
  const rows = opponents({ b, meId: 'me', mine: b.stable.bugs[1], odds: ODDS[2] });
  assert.equal(rows[0].win, 0.3); assert.equal(rows[0].risk, 50);
  assert.equal(rows[1].win, 0.25);
  // odds still in flight for the last bug picked are never shown against the new one
  assert.equal(opponents({ b, meId: 'me', mine: b.stable.bugs[1], odds: ODDS[1] })[1].win, null);
  assert.equal(opponents({ b, meId: 'me', mine: b.stable.bugs[1] })[1].win, null, 'nothing until the odds are in');
});

test('ring: a bug you already called out carries the challenge', () => {
  const b = board({ challenges: { incoming: [], outgoing: [{ id: 'c1', to: 'ada', toBug: 7, stake: 20, expiresAt: 9e9 }] } });
  const row = opponents({ b, meId: 'me', mine: b.stable.bugs[0] }).find((r) => r.key === 'call:ada:7');
  assert.equal(row.sent.id, 'c1');
});

test('ring: friends, not bugs: whatever wants you first, then open bouts, then who you wait on, then the rest', () => {
  const roster = [
    { id: 7, ownerId: 'ada', owner: 'Ada', name: 'Lamprima', species: 'lamprima', level: 8, fights: true },
    { id: 9, ownerId: 'bess', owner: 'Bess', name: 'Halobates', species: 'halobates', level: 6, fights: true },
    { id: 3, ownerId: 'cy', owner: 'Cy', name: 'Pyrops', species: 'pyrops', level: 6, fights: true, fainted: true },
    { id: 4, ownerId: 'dot', owner: 'Dot', name: 'Sagra', species: 'sagra', level: 6, fights: true, inRing: true },
    { id: 5, ownerId: 'eve', owner: 'Eve', name: 'Umbonia', species: 'umbonia', level: 6, fights: true },
    { id: 6, ownerId: 'fay', owner: 'Fay', name: 'Baby', species: 'umbonia', level: 1, fights: false },
    { id: 1, ownerId: 'me', owner: 'Me', name: 'Bug1', species: 'manticora', level: 5, fights: true },
  ];
  const b = board({
    roster,
    playerChallenges: { incoming: [{ id: 'g1', from: 'eve', fromName: 'Eve', bugs: [{}, {}], stake: 100, expiresAt: 9e9 }], outgoing: [{ id: 'g2', to: 'cy', toName: 'Cy', expiresAt: 8e9 }] },
    vsPeople: { eve: { w: 3, l: 1, d: 0 } },
    rivals: { dot: { h2h: { w: 0, l: 1, d: 0, last: { at: 500, result: 'lost', yours: 'Bug1', theirs: 'Sagra' } } } },
    fights: [{ id: 'f1', at: 500, winner: 0, sides: [{ ownerId: 'dot', name: 'Sagra' }, { ownerId: 'me', name: 'Bug1' }] }],
  });
  const rows = people(b, 'me');
  assert.deepEqual(rows.map((r) => `${r.kind}:${r.id}`), ['squad-accept:eve', 'bout:bess', 'person:cy', 'person:dot', 'person:ada']);
  assert.equal(rows[0].tag, 'called'); assert.match(rows[0].line, /up to 2 bugs · \$100 each/);
  assert.deepEqual(rows[0].stats, { bugs: 1, top: 6, rec: { w: 3, l: 1, d: 0 } }, 'bugs kept, best level, record against people');
  assert.equal(rows[1].tag, 'now'); assert.equal(rows[1].line, 'Halobates is standing in the ring');
  assert.equal(rows[2].tag, 'waiting'); assert.equal(rows[2].allOut, true, 'every bug of theirs is at the Bug Center');
  assert.equal(rows[3].tag, 'ring');
  assert.ok(!rows.some((r) => r.id === 'fay'), 'nobody whose bugs are all too young to fight');

});

test('ring: one petty line per friend, from your record against each other', () => {
  const ago = () => '2 d ago', now = 10 * 86400e3, last = (result, at = now - 1) => ({ at, result, yours: 'Pinchy', theirs: 'Gus' });
  assert.equal(grudgeLine(null, ago, now), 'Never fought you. Suspicious.');
  assert.equal(grudgeLine({ w: 5, l: 3, d: 0, last: last('won', 0) }, ago, now), 'You lead 5–3.', 'an old fight is not mentioned');
  assert.equal(grudgeLine({ w: 3, l: 5, d: 0, last: last('lost') }, ago, now), 'Leads you 5–3. Beat you 2 d ago.');
  assert.equal(grudgeLine({ w: 1, l: 4, d: 0 }, ago, now), 'Your nemesis. Leads you 4–1.');
  assert.equal(grudgeLine({ w: 4, l: 1, d: 0 }, ago, now), 'You own them, 4–1.');
  assert.equal(grudgeLine({ w: 1, l: 1, d: 1, last: last('draw') }, ago, now), 'Even at 1–1, 1 drawn. Drew with you 2 d ago.');
  assert.equal(lastTime({ last: last('lost') }, 'Kash', ago), "Last time Kash's Gus beat your Pinchy, 2 d ago.");
  assert.equal(lastTime({ last: last('won') }, 'Kash', ago), "Last time your Pinchy beat Kash's Gus, 2 d ago.");
  assert.equal(lastTime(null, 'Kash', ago), '');
  assert.equal(rotLine({ by: 'them', at: 1 }), 'Let your Grudge Match rot.');
  assert.equal(rotLine({ by: 'you', at: 1 }), 'You let theirs rot. They noticed.');
  assert.equal(rotLine(null), '');
  assert.equal(grudgeLine({ w: 3, l: 5, d: 0, last: last('lost') }, ago, now, { recent: false }), 'Leads you 5–3.', 'the sheet says it with the bugs named instead');
});

test('ring: incoming challenges read from your corner', () => {
  const [c] = incoming(board({ challenges: { incoming: [{ id: 'x', line: 0.8, stake: 20, risk: 5 }], outgoing: [] } }));
  assert.equal(Math.round(c.win * 100), 20); assert.equal(c.risk, 5);
});

test('ring: stake chips fit the wallet and the $10 step; free is always offered', () => {
  assert.ok(STAKE_PRESETS.every((v) => v % 10 === 0));
  assert.deepEqual(stakeChips(board()), STAKE_PRESETS);
  assert.deepEqual(stakeChips(board({ bankroll: 60 })), [0, 10, 50]);
  assert.deepEqual(stakeChips(board({ bankroll: 0 })), [0]);
  assert.equal(openingStake(board()), 100);
  assert.equal(openingStake(board({ bankroll: 75 })), 70);
  assert.equal(cleanStake('15', board()), null);
  assert.equal(cleanStake('', board()), null);
  assert.equal(cleanStake('-10', board()), null);
  assert.equal(cleanStake('30', board()), 30);
});

test('ring: what each corner puts up', () => {
  assert.deepEqual(termsFor('bout', { stake: 50, risk: 33 }), { you: 33, them: 50 });
  assert.deepEqual(termsFor('accept', { stake: 20, risk: 5 }), { you: 5, them: 20 });
  assert.deepEqual(termsFor('call', { stake: 100, win: 0.4 }), { you: 100, them: riskFor(100, 0.4) });
  assert.deepEqual(termsFor('call', { stake: 0, win: 0.4 }), { you: 0, them: 0 });
  assert.deepEqual(termsFor('post', { stake: 50 }), { you: 50, them: null });
});

test('ring: the big button says why it is off, in the order you would fix it', () => {
  const b = board(), mine = b.stable.bugs[0];
  const [row] = opponents({ b, meId: 'me', mine });
  assert.equal(blocker({ mine, b, kind: 'bout', row }), '');
  assert.match(blocker({ mine: null, b, kind: 'bout', row }), /hatched bug/);
  assert.match(blocker({ mine, b, kind: 'bout', row, unsaved: true }), /Save or discard/);
  assert.match(blocker({ mine: { ...mine, fainted: true }, b, kind: 'bout', row }), /fainted/);
  assert.match(blocker({ mine, b: { ...b, bankroll: 10 }, kind: 'bout', row }), /You need \$33/);
  assert.match(blocker({ mine, b: { ...b, openBout: { id: 'o' } }, kind: 'bout', row }), /Cancel your open bout/);
  assert.match(blocker({ mine, b: { ...b, serverNow: 9999 }, kind: 'bout', row }), /closed/);
  assert.match(blocker({ mine, b: { ...b, stable: { bugs: [{ ...mine, heesheeHeld: true }] } }, kind: 'call', row }), /your bug is lost/);
  const call = { id: 'c', toBug: 1, risk: 5, wait: 'Waiting — Hank is in a fight' };
  assert.equal(blocker({ mine, b, kind: 'accept', call }), call.wait);
  assert.equal(blocker({ mine, b, kind: 'accept', call: { ...call, wait: undefined } }), '');
  assert.match(blocker({ mine, b, kind: 'accept', call: { ...call, wait: undefined, toBug: 99 } }), /not in your barn/);
  assert.match(blocker({ mine, b, kind: 'call', stake: 5000 }), /You need \$5,000/);
});

test('ring: you fight with the bug you picked, else the first one standing', () => {
  const fighters = fightersOf({ stable: { bugs: [bug(1, { fainted: true }), { id: 3, stage: 'egg' }, bug(2)] } });
  assert.deepEqual(fighters.map((f) => f.id), [1, 2]);
  assert.equal(pickMine(fighters, null).id, 2);
  assert.equal(pickMine(fighters, 1).id, 1);
  assert.equal(pickMine([], null), null);
});

test('ring: type edge in words', () => {
  assert.equal(typeof edgeNote('manticora', 'halobates'), 'string');
  assert.equal(edgeNote('manticora', 'manticora'), '');
});

test('ring: the page never scrolls; motion has a reduced-motion fallback', () => {
  const css = fs.readFileSync(new URL('../client/src/barn/ring-start.css', import.meta.url), 'utf8');
  assert.match(css, /\.barn-ring\.rs \{[^}]*overflow: hidden/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  const fx = fs.readFileSync(new URL('../client/src/barn/FightFx.jsx', import.meta.url), 'utf8');
  assert.match(fx, /reduced \? FIGHT_STILL_MS : FIGHT_MS/);
});

test('ring: nothing in the bout flow can open the phone keyboard (the Other stake is an in-page pad)', () => {
  for (const f of ['Ring.jsx', 'FightFx.jsx', 'Bout.jsx']) {
    const src = fs.readFileSync(new URL(`../client/src/barn/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /<input|<textarea|<select|contentEditable|autoFocus/, `${f} has a field that could raise the keyboard`);
  }
  const ring = fs.readFileSync(new URL('../client/src/barn/Ring.jsx', import.meta.url), 'utf8');
  assert.match(ring, /function StakePad/);
  assert.match(ring, /window\.scrollTo\(0, 0\)/, 'the sheet puts the page back at the top');
  const css = fs.readFileSync(new URL('../client/src/barn/ring-start.css', import.meta.url), 'utf8');
  assert.match(css, /html\.rs-lock/);
});
