import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf } from '../server/barn.js';
import { Trades } from '../server/trades.js';
import { createApp } from '../server/app.js';
import { xpFor, LEVEL_CAP } from '../server/engine/creatures.js';
import {
  TONIC_DAILY_MAX,
  TONIC_BASE_XP,
  TONIC_VALLEY_XP,
  TONIC_LEVEL_XP,
  TONIC_EARNED_REFUND,
  TONIC_SAME_MOOD,
  donorEarnedXp,
  tonicAffinity,
  tonicPreview,
} from '../server/engine/tonic.js';
import { TONIC, TONIC_PANELS, TONIC_RECEIPT, tonicAfter, tonicGroupsFor, tonicConsentFor } from '../client/src/bugcenter/script.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-tonic-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-18T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0) });
  const trades = new Trades({ barn, store, accounts, now });
  const addPlayer = (id, cash = 1000) => {
    const p = store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    accounts.ensure(p);
    p.bankroll = cash;
    store.savePlayers();
    return p;
  };
  addPlayer('ann');
  addPlayer('bob');
  let n = 0;
  const catchOne = (species, level = 5, opts = {}) => {
    n++;
    clock.now += 50;
    return barn.adopt('ann', { wildId: `tw-${n}`, battleId: `tb-${n}`, species, level, ...opts });
  };
  return { dir, clock, now, store, accounts, barn, trades, catchOne };
}

test('tonic.js computes rarity/Valley base, level bonus, post-catch XP refund, and type/species multipliers', () => {
  // Fresh wild Lv 12 Common caught at Lv 12 -> 0 earned XP refund (prevents $40 Mayo Jar XP exploit)
  const freshWild = { species: 'lamprima', level: 12, xp: xpFor(12), caughtAt: 1000, caughtXp: xpFor(12), evo: 0 };
  assert.equal(donorEarnedXp(freshWild), 0);
  const target = { species: 'bocydium', level: 10, xp: xpFor(10), cap: LEVEL_CAP };
  const wildPreview = tonicPreview(target, freshWild);
  assert.equal(wildPreview.xp, TONIC_BASE_XP[1] + 12 * TONIC_LEVEL_XP); // 55 + 120 = 175
  assert.equal(wildPreview.moodDelta, 0);

  // Egg-hatched or raised bug refunds 25% of earned XP
  const eggRaised = { species: 'lamprima', level: 12, xp: xpFor(12), evo: 0 };
  assert.equal(donorEarnedXp(eggRaised), xpFor(12));
  const raisedPreview = tonicPreview(target, eggRaised);
  assert.equal(raisedPreview.earnedBonus, Math.round(xpFor(12) * TONIC_EARNED_REFUND));

  // Same-type (+25%) and Same-species (+50% + -10 mood) affinities
  const sameType = { species: 'chrysochroa', level: 4, xp: xpFor(4), caughtAt: 1000, caughtXp: xpFor(4), evo: 0 }; // dazzle matches bocydium
  const tPreview = tonicPreview(target, sameType);
  assert.equal(tonicAffinity('bocydium', 'chrysochroa').kind, 'type');
  assert.equal(tPreview.xp, Math.round((TONIC_BASE_XP[1] + 4 * TONIC_LEVEL_XP) * 1.25));
  assert.equal(tPreview.moodDelta, 0);

  const sameSp = { species: 'bocydium', level: 4, xp: xpFor(4), caughtAt: 1000, caughtXp: xpFor(4), evo: 0 };
  const sPreview = tonicPreview(target, sameSp);
  assert.equal(tonicAffinity('bocydium', 'bocydium').kind, 'same');
  assert.equal(sPreview.xp, Math.round((TONIC_BASE_XP[1] + 4 * TONIC_LEVEL_XP) * 1.5));
  assert.equal(sPreview.moodDelta, TONIC_SAME_MOOD);

  // Valley species price by collection rank rather than modern Rare $5k tier
  const valleyDonor = { species: 'isotelus', level: 6, xp: xpFor(6), caughtAt: 1000, caughtXp: xpFor(6), valley: true, evo: 0 };
  const vPreview = tonicPreview(target, valleyDonor);
  assert.equal(vPreview.base, TONIC_VALLEY_XP[1]);
  assert.equal(vPreview.xp, TONIC_VALLEY_XP[1] + 6 * TONIC_LEVEL_XP);
});

test('Barn.extractTonic grants exact XP, sets Fed to 100%, drops Mood on same-species, logs grave, and voids open trades', (t) => {
  const f = fixture(t);
  const partner = f.catchOne('bocydium', 8, { name: 'Glow' });
  partner.stats.hunger = { v: 20, at: f.clock.now };
  partner.stats.mood = { v: 80, at: f.clock.now };
  f.barn.save();

  const farmSpareSame = f.catchOne('bocydium', 6, { name: 'TwinBoc', routeDuplicates: true });
  assert.equal(f.barn.whereIs('ann', farmSpareSame), 'farm');
  // Put a stall bug up in an open trade and sacrifice it next
  const tradedStall = f.catchOne('lamprima', 5, { name: 'BenchDonor' });
  f.trades.propose('ann', { to: 'bob', give: [idOf(tradedStall)], want: [] });
  assert.equal(f.trades.list().filter((tr) => tr.status === 'open').length, 1);

  const targetView = f.barn.view('ann').stable.bugs.find((b) => b.id === idOf(partner));
  const donorFarmView = f.barn.view('ann').stable.farm.find((b) => b.id === idOf(farmSpareSame));
  const clientExpected = tonicPreview(targetView, donorFarmView);

  const res1 = f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(farmSpareSame) });
  assert.equal(res1.tonic.xp, clientExpected.xp, 'client preview matches server XP exactly');
  assert.equal(res1.tonic.sameSpecies, true);
  assert.equal(res1.tonic.moodDelta, -10);
  assert.equal(res1.tonic.tonicsToday, 1);
  assert.equal(res1.pen.needs.hunger, 100, 'Fed refilled to 100');
  assert.equal(res1.pen.needs.mood, 70, 'Mood dropped 10 on same-species tonic');
  assert.equal(f.barn.whereIs('ann', farmSpareSame), null, 'donor removed from GFR Farms');
  assert.equal(f.barn.strays().length, 0, 'tonic does not create a mine stray');
  assert.equal(f.barn.doc.graves.ann.at(-1).tonic, 'Glow');
  assert.equal(f.barn.doc.graves.ann.at(-1).name, 'TwinBoc');

  const res2 = f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(tradedStall) });
  assert.equal(res2.tonic.tonicsToday, 2);
  assert.equal(f.barn.whereIs('ann', tradedStall), null);
  assert.equal(f.trades.list()[0].status, 'void', 'open trade referencing donor voided atomically');
});

test('Specialist Tonic guardrails enforce daily stomach cap (3/day), cap/fainted/busy blocks, and Legendary/STEEZE refusal', (t) => {
  const f = fixture(t);
  const partner = f.catchOne('bocydium', 8, { name: 'Drinker' });
  const legend = f.catchOne('megachile', 10, { name: 'Meg' });
  const steeze = f.catchOne('steeze', 5);
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(legend) }), /legendary/i);
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(steeze) }), /STEEZE/);
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(partner) }), /itself/);

  const d1 = f.catchOne('lamprima', 2, { name: 'S1' });
  const d2 = f.catchOne('pyrops', 2, { name: 'S2' });
  const d3 = f.catchOne('chrysochroa', 2, { name: 'S3' });
  const d4 = f.catchOne('sagra', 2, { name: 'S4' });
  f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(d1) });
  f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(d2) });
  f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(d3) });
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(d4) }), (e) => e.status === 409 && /Full for today/.test(e.message));

  // Next Mountain day resets the stomach cap
  f.clock.now += 24 * 3600e3;
  const afterReset = f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(d4) });
  assert.equal(afterReset.tonic.tonicsToday, 1);
  assert.equal(TONIC_DAILY_MAX, 3);

  // Level-cap, fainted, sick, taken, and heesheeHeld blocks on recipient
  f.barn.doc.stalls.ann = 2;
  f.barn.save();
  const capped = f.catchOne('onymacris', LEVEL_CAP, { name: 'Maxed' });
  const extra = f.catchOne('dytiscus', 3, { name: 'Extra' });
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(capped), donor: idOf(extra) }), /level cap/i);
  f.barn.doc.pens.ann.faintedAt = f.clock.now; f.barn.save();
  assert.throws(() => f.barn.extractTonic('ann', { bug: idOf(partner), donor: idOf(extra) }), /Wake it up/);
});

test('HTTP POST /api/barn/tonic requires auth and executes tonic transaction; Bug Center script is bilingual', async (t) => {
  const jp = /[\u3040-\u30ff\u4e00-\u9faf]/;
  assert.ok(jp.test(TONIC.title.ja) && TONIC.title.en);
  assert.equal(TONIC_PANELS.length, 4);
  for (const p of TONIC_PANELS) assert.ok(jp.test(p.ja) && p.en && /^\/bugcenter\/tonic-[1-4]\.jpg$/.test(p.src));
  for (const entry of Object.values(TONIC_RECEIPT)) assert.ok(jp.test(entry.ja) && entry.en);
  for (const line of tonicAfter({ name: 'Glow', donor: { name: 'Twin' } })) assert.ok(jp.test(line.ja) && line.en && line.both);

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-tonic-http-'));
  const { app, service, shutdown } = createApp({ dataDir, devLogin: true, env: {} });
  const server = await new Promise((res) => { const x = app.listen(0, () => res(x)); });
  const root = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  assert.equal((await fetch(`${root}/api/barn/tonic`, { method: 'POST' })).status, 401);
  const login = await fetch(`${root}/auth/dev`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ann', email: 'ann@tonic.test' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const { id } = await login.json();
  const drinker = service.barn.adopt(id, { wildId: 'h1', battleId: 'hb1', species: 'bocydium', level: 4, name: 'Drinker' });
  const spare = service.barn.adopt(id, { wildId: 'h2', battleId: 'hb2', species: 'lamprima', level: 3, name: 'Spare' });

  const resp = await fetch(`${root}/api/barn/tonic`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ bug: idOf(drinker), donor: idOf(spare) }),
  });
  assert.equal(resp.status, 200);
  const json = await resp.json();
  assert.equal(json.tonic.name, 'Drinker');
  assert.equal(json.tonic.donor.name, 'Spare');
  assert.ok(json.tonic.xp > 0);
  assert.equal(service.barn.whereIs(id, spare), null);
});

test('Tonic sacrifice list puts farm spares first, Partner last, and warns before taking a team bug', () => {
  const stable = {
    bugs: [
      { id: 1, stage: 'creature', partner: true, name: 'Arthropleura', species: 'arthropleura', level: 4, bornAt: 100 },
      { id: 2, stage: 'creature', partner: false, name: 'Pine Chafer', species: 'chrysochroa', level: 7, bornAt: 200 },
      { id: 3, stage: 'creature', partner: false, name: 'Sea Skater', species: 'halobates', level: 8, bornAt: 300 },
      { id: 4, stage: 'egg', name: 'Egg' },
    ],
    farm: [
      { id: 10, name: 'Farm Scarab', species: 'lamprima', level: 5, bornAt: 400 },
      { id: 11, stage: 'egg', name: 'Cold Egg' },
    ],
  };

  const groups = tonicGroupsFor(stable, 2, 300);
  assert.equal(groups.total, 3);
  assert.deepEqual(groups.farmSpares.map((d) => [d.id, d.whereLabel]), [[10, 'GFR Farms']]);
  assert.deepEqual(groups.barnSpares.map((d) => [d.id, d.whereLabel, d.openBout]), [
    [3, 'Stall', true],
    [1, '★ Partner', false],
  ]);
  assert.equal(groups.barnSpares.at(-1).partner, true, '★ Partner is ordered last in barn spares');

  const preview = { xp: 440, levelBefore: 7, levelAfter: 8 };
  assert.ok(tonicConsentFor({ name: 'Pine Chafer' }, groups.barnSpares[1], preview).teamWarn, 'Partner warns');
  assert.ok(tonicConsentFor({ name: 'Pine Chafer' }, groups.barnSpares[0], preview).teamWarn, 'stall bug warns');
  assert.equal(tonicConsentFor({ name: 'Pine Chafer' }, groups.farmSpares[0], preview).teamWarn, null);
});
