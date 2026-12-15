import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BOTCH_ODDS, idOf } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines, wildLevelFor, STICK_ID, STICK_LEVEL, STEEZE_ID, STEEZE_LEVEL, LEGEND_LEVEL } from '../server/mines.js';
import { Pvp, WILD, caughtLevel } from '../server/pvp.js';
import { STAGE_CAPS, LEVEL_CAP, xpFor, ROSTER } from '../server/engine/creatures.js';
import { movesFor, effectiveStats, statTotal } from '../server/engine/bug-combat.js';
import { rarityOf } from '../server/engine/bug-types.js';
import { startBout, stepBout, odds, line } from '../server/engine/bout.js';
import { wildAt } from '../server/engine/wild-roam.js';
import { healRequest } from '../client/src/bugcenter/script.js';

const V = { rulesVersion: 2 };
const NOW = Date.parse('2026-12-14T18:00:00Z');
const SECRET = /evolv|stage|level cap/i;

function fixture(t, { roll = 0, bankroll = 2000 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-rebal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: NOW }, now = () => clock.now;
  const f = { dir, clock, roll };
  f.store = new Store(dir);
  f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({
    store: f.store, accounts: f.accounts, now, incubateMs: 1000,
    eggInt: (n) => (n === 100000 ? 99999 : 0),
    evoInt: (n) => (n === 1000 ? f.roll : n === BOTCH_ODDS ? 1 : 0),
  });
  f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
  f.mines = new Mines({
    store: f.store, accounts: f.accounts, barn: f.barn, now,
    randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: () => 0, poolInt: () => 40000, wormInt: (n) => n - 1,
  });
  f.pvp = new Pvp({
    store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn,
    avatars: null, now, randInt: () => 0,
  });
  f.addPlayer = (id = 'ann', money = bankroll) => {
    const p = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: NOW - 30 * 86400e3 };
    f.accounts.ensure(p); p.bankroll = money; f.store.savePlayers();
    return p;
  };
  f.ann = f.addPlayer('ann');
  f.partner = (level = 1, id = 'ann', species = 'lamprima') => {
    f.barn.layEgg(id); clock.now += 2000; f.barn.view(id);
    const pen = f.barn.doc.pens[id];
    Object.assign(pen, { species, xp: xpFor(level) });
    f.barn.save();
    return pen;
  };
  return f;
}

test('all stages reach level 30 without evolving', (t) => {
  assert.deepEqual(STAGE_CAPS, [LEVEL_CAP, LEVEL_CAP, LEVEL_CAP]);
  const f = fixture(t);
  const pen = f.partner(30);
  const v1 = f.barn.view('ann').pen;
  assert.deepEqual([v1.evo, v1.level, v1.cap, v1.xpNext], [0, 30, 30, null]);
  pen.evo = 1; f.barn.save();
  const v2 = f.barn.view('ann').pen;
  assert.deepEqual([v2.evo, v2.level, v2.cap, v2.xpNext], [1, 30, 30, null]);
});

test('holdForm keeps a Stage I or Stage II bug from evolving up to Lv 30, and un-holding restores eligibility', (t) => {
  const f = fixture(t, { roll: 0 });
  f.partner(30);
  assert.equal(f.barn.rollPurple('ann'), true);
  assert.ok(f.barn.view('ann').pen.evolveReady);
  assert.ok(f.mines.evolveReadyOf('ann').evolveReady);

  const held = f.barn.setHoldForm('ann', { hold: true });
  assert.equal(held.pen.holdForm, true);
  assert.equal(held.pen.evolveReady, undefined);
  assert.equal(f.mines.evolveReadyOf('ann').evolveReady, undefined);
  assert.equal(f.barn.due('ann', 0), null);
  assert.equal(f.barn.rollPurple('ann'), false);
  const shift = f.mines.start(f.ann, V);
  assert.equal(shift.purple, undefined);
  f.mines.quit(f.ann, shift.shiftId, V);

  const unheld = f.barn.setHoldForm('ann', { hold: false });
  assert.equal(unheld.pen.holdForm, undefined);
  assert.ok(unheld.pen.evolveReady);
  assert.equal(f.barn.rollPurple('ann'), true);

  // Stage II hold works identically against rollCollect
  f.barn.doc.pens.ann.evo = 1; f.barn.save();
  assert.equal(f.barn.rollCollect('ann'), true);
  f.barn.setHoldForm('ann', { hold: true });
  assert.equal(f.barn.rollCollect('ann'), false);
  assert.equal(f.barn.view('ann').pen.evolveReady, undefined);
});

test('declineEvolve on /api/barn/heal cures sick or taken bugs for $0 and 0 donors and sets holdForm', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-rebal-http-'));
  const { app, service, shutdown } = createApp({ dataDir, devLogin: true, now: () => NOW, env: {} });
  const server = await new Promise((res) => { const x = app.listen(0, '127.0.0.1', () => res(x)); });
  const root = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  const login = await fetch(root + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ty', email: 'ty@x.test' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (m, u, b) => {
    const r = await fetch(root + '/api' + u, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json() };
  };

  const me = (await call('GET', '/me')).body;
  service.accounts.change(service.store.players[me.id], 1234 - service.store.players[me.id].bankroll, 'dev', 'test');
  const at = service.now();
  service.barn.doc.pens[me.id] = {
    stage: 'creature', name: 'Lamprima', species: 'lamprima', eggAt: at, bornAt: at, caughtAt: at, fedAt: at, dayXpAt: at,
    xp: xpFor(14), cap: 30, sick: at, faintedAt: at, faintedIn: 'purple', combatVersion: 1, cool: {},
    stats: { hunger: { v: 80, at }, mood: { v: 80, at } },
  };
  service.barn.doc.bench[me.id] = [{
    stage: 'creature', name: 'Spare', species: 'onymacris', eggAt: at + 1, bornAt: at + 1, caughtAt: at + 1, fedAt: at, dayXpAt: at,
    xp: xpFor(5), cap: 30, combatVersion: 1, cool: {}, stats: { hunger: { v: 80, at }, mood: { v: 80, at } },
  }];
  service.barn.save();

  const reqBody = healRequest({ id: at }, { decline: true });
  assert.deepEqual(reqBody, { bug: at, declineEvolve: true });
  const dec1 = await call('POST', '/barn/heal', reqBody);
  assert.equal(dec1.status, 200);
  assert.equal(dec1.body.cost, 0);
  assert.equal(dec1.body.declinedEvolve, true);
  assert.equal(dec1.body.pen.evo, 0);
  assert.equal(dec1.body.pen.sick, undefined);
  assert.equal(dec1.body.pen.fainted, false);
  assert.equal(dec1.body.pen.holdForm, true);
  assert.equal(service.store.players[me.id].bankroll, 1234);

  // Release leash via HTTP, mark taken as Stage II, decline with donor waiting
  const unhold = await call('POST', '/barn/hold-form', { bug: at, hold: false });
  assert.equal(unhold.status, 200);
  assert.equal(unhold.body.pen.holdForm, undefined);

  Object.assign(service.barn.doc.pens[me.id], { evo: 1, xp: xpFor(25), taken: at + 100, faintedAt: at + 100, faintedIn: 'collected' });
  service.barn.save();
  const dec2 = await call('POST', '/barn/heal', { bug: at, declineEvolve: true });
  assert.equal(dec2.status, 200);
  assert.equal(dec2.body.pen.evo, 1);
  assert.equal(dec2.body.pen.taken, undefined);
  assert.equal(dec2.body.pen.holdForm, true);
  assert.equal(service.barn.doc.bench[me.id].length, 1, 'donor bug is spared');
  assert.equal(service.store.players[me.id].bankroll, 1234);

  // Pre-surgery UI text in Barn.jsx and BugCenter.jsx stays clear of SECRET words
  const barnSrc = fs.readFileSync(new URL('../client/src/barn/Barn.jsx', import.meta.url), 'utf8');
  const consentSrc = fs.readFileSync(new URL('../client/src/bugcenter/BugCenter.jsx', import.meta.url), 'utf8').match(/function Consent\([\s\S]*?\n}\n/)[0];
  assert.doesNotMatch(consentSrc.replace(/data-test="[^"]*"|className="[^"]*"/g, ''), /evolv|stageName|level cap|capBefore/i);
  const holdLines = barnSrc.match(/data-test="barn-(?:hold|held|unhold)-form"[^\n]*/g) || [];
  assert.ok(holdLines.length >= 2);
  for (const l of holdLines) {
    const visible = l.replace(/data-test="[^"]*"|pen\.evolveReady(?:\.from)?/g, '');
    assert.doesNotMatch(visible, SECRET);
  }
});

test('Stage I, Stage II and Stage III have real tradeoffs at Lv 15-30 while Late Bloomers still surge on evolution', () => {
  const s1Stats = effectiveStats('lamprima', 0);
  const s2Stats = effectiveStats('lamprima', 1);
  const s3Stats = effectiveStats('lamprima', 2);
  assert.deepEqual(s1Stats, s2Stats);
  assert.equal(s3Stats.def, Math.min(8, s1Stats.def + 1));
  assert.equal(s3Stats.spd, Math.max(1, s1Stats.spd - 1));
  assert.equal(s3Stats.hp, s1Stats.hp);
  assert.equal(s3Stats.atk, s1Stats.atk);

  // Late Bloomers still gain LATE_BLOOM_BONUS instead of trading SPD
  assert.ok(statTotal(effectiveStats('onymacris', 1)) > statTotal(effectiveStats('onymacris', 0)));
  assert.ok(statTotal(effectiveStats('onymacris', 2)) > statTotal(effectiveStats('onymacris', 1)));

  // Stage I Lv 23 moves: boosted basic/signature/normal + crit + 3 capstone uses
  const m1 = movesFor('lamprima', 23, 0, 0);
  const m2 = movesFor('lamprima', 23, 0, 1);
  const m3 = movesFor('lamprima', 23, 0, 2);
  assert.ok(m1.find((m) => m.id === 'basic').power > m2.find((m) => m.id === 'basic').power);
  assert.ok(m1.find((m) => m.id === 'basic').criticalChance > m2.find((m) => m.id === 'basic').criticalChance);
  assert.ok(m1.find((m) => m.id === 'signature').power > m2.find((m) => m.id === 'signature').power);
  assert.equal(m1.find((m) => m.id === 'capstone').uses, 3);
  assert.ok(m2.find((m) => m.id === 'technique').power > m1.find((m) => m.id === 'technique').power);
  assert.ok(m2.find((m) => m.id === 'coverage').power > m1.find((m) => m.id === 'coverage').power);
  assert.equal(m2.find((m) => m.id === 'normal').power, m1.find((m) => m.id === 'normal').power);
  assert.equal(m3.find((m) => m.id === 'capstone').heal, m2.find((m) => m.id === 'capstone').heal + 5);

  // Stage I Lv 30 vs Stage III Lv 30 is competitive: balanced brawlers hold ~40% and fast strikers even edge ahead
  const p = line({ species: 'lamprima', name: 'Pure', level: 30, evo: 0 }, { species: 'lamprima', name: 'Mech', level: 30, evo: 2 });
  assert.ok(p > 0.25 && p < 0.75, `Stage I vs Stage III mirror odds (lamprima): ${p}`);
  const fast = line({ species: 'chrysochroa', name: 'Pure', level: 30, evo: 0 }, { species: 'chrysochroa', name: 'Mech', level: 30, evo: 2 });
  assert.ok(fast >= 0.45, `Stage I speedster stays competitive at Lv 30: ${fast}`);

  // odds() parity with pure Stage I crit/power boosts in stepBout
  const S = startBout({ species: 'lamprima', name: 'Pure', level: 24, evo: 0 }, { species: 'eupholus', name: 'Foe', level: 24, evo: 2 }, 'pure-odds');
  const o = odds(S, 0);
  assert.ok(o.basic.crit > 0.08);
  const evs = stepBout(S, 'basic', 'basic');
  assert.ok(evs.some((e) => e.type === 'move'));
});

test('wildLevelFor scales by rarity around refLevel, and keeps Legendaries, STEEZE and strays special', () => {
  const commons = [], uncommons = [], rares = [];
  for (let i = 0; i < 120; i++) {
    commons.push(wildLevelFor({ id: `2026-12-14:${i}`, species: 'lamprima', refLevel: 15 }));
    uncommons.push(wildLevelFor({ id: `2026-12-14:${i}`, species: 'ceroplophana', refLevel: 15 }));
    rares.push(wildLevelFor({ id: `2026-12-14:${i}`, species: 'phloeodes', refLevel: 15 }));
  }
  assert.ok(commons.every((l) => l >= 12 && l <= 15), `commons stay at or below 15: ${commons.slice(0, 10)}`);
  assert.ok(uncommons.every((l) => l >= 14 && l <= 17), `uncommons stay -1..+2 around 15: ${uncommons.slice(0, 10)}`);
  assert.ok(rares.every((l) => l >= 15 && l <= 19), `rares stay 0..+4 around 15: ${rares.slice(0, 10)}`);
  assert.ok(rares.some((l) => l === 15) && rares.filter((l) => l > 15).length > rares.filter((l) => l === 15).length * 2, 'rares are rarely at refLevel and usually above');

  assert.equal(wildLevelFor({ id: 'x', species: STICK_ID, refLevel: 5 }), STICK_LEVEL);
  assert.equal(wildLevelFor({ id: 'x', species: STEEZE_ID, refLevel: 25 }), STEEZE_LEVEL);
  assert.equal(wildLevelFor({ id: 'x', species: 'megachile', refLevel: 3 }), LEGEND_LEVEL);
  assert.equal(wildLevelFor({ id: 'x', species: 'meganeura', refLevel: 20 }), 24);
  assert.equal(wildLevelFor({ id: 'x', species: 'phloeodes', refLevel: 29 }), 30);
  assert.equal(wildLevelFor({ id: 'x', species: 'lamprima', refLevel: 1 }), 1);
  assert.equal(wildLevelFor({ id: 'x', species: 'lamprima', refLevel: null }), null);
});

test('mineLevel ignores GFR Farms, guards against high-level stall ringers, and caught arrival clamps to fighter level', (t) => {
  const f = fixture(t);
  f.partner(4); // Lv 4 active partner
  const farmBug = { ...structuredClone(f.barn.doc.pens.ann), name: 'Veteran', eggAt: f.clock.now + 10, bornAt: f.clock.now + 10, xp: xpFor(28), farmedAt: f.clock.now };
  f.barn.doc.farm.ann = [farmBug];
  // Put a Lv 20 ringer in stall 2, NOT in the 3-bug mine party (park another Lv 4 in party instead)
  f.barn.doc.stalls.ann = 2;
  const partyMate = { ...structuredClone(f.barn.doc.pens.ann), name: 'Buddy', eggAt: f.clock.now + 20, bornAt: f.clock.now + 20, xp: xpFor(4), benchedAt: f.clock.now };
  const thirdMate = { ...structuredClone(f.barn.doc.pens.ann), name: 'Third', eggAt: f.clock.now + 30, bornAt: f.clock.now + 30, xp: xpFor(4), benchedAt: f.clock.now };
  const ringer = { ...structuredClone(f.barn.doc.pens.ann), name: 'Ringer', eggAt: f.clock.now + 40, bornAt: f.clock.now + 40, xp: xpFor(20), benchedAt: f.clock.now };
  f.barn.doc.bench.ann = [partyMate, thirdMate, ringer];
  f.barn.doc.parties.ann = [idOf(partyMate), idOf(thirdMate)];
  f.barn.save();

  assert.equal(f.barn.mineLevel('ann'), 4, 'GFR Farms Lv 28 and excluded Lv 20 stall ringer are ignored');

  const s = f.mines.start(f.ann, V);
  f.pvp.tick(f.ann, { ...V, shiftId: s.shiftId });
  const wild = s.wilds[0];
  assert.ok(wild.level <= 8, 'spawn preview scales to the Lv 4 mine party');

  // If the miner tries to sneak in the Lv 20 ringer via `bug`, startWild rescales up to Lv 20!
  Object.assign(f.pvp.presence.get('ann'), wildAt(wild, f.clock.now));
  const view = f.pvp.meetWild(f.ann, { shiftId: s.shiftId, wildId: wild.id, bug: idOf(ringer) });
  const expected = wildLevelFor({ id: wild.id, species: wild.species, refLevel: 20 });
  assert.equal(view.battle.them.level, expected);

  // Knock out a higher-level Rare wild and confirm arrival clamps to fighter level (WILD.keepAbove = 0)
  assert.equal(WILD.keepAbove, 0);
  assert.equal(caughtLevel(18, 14), 14);
  const battle = f.pvp.battles.get(view.battle.id);
  battle.wild.species = 'phloeodes';
  battle.wild.level = 24;
  battle.fight.S.hp[1] = 0;
  f.pvp.fights.finish(battle.fight, 0);
  f.shop.buy(f.ann, 'jar');
  const jar = f.pvp.jar(f.ann, { battleId: battle.id });
  assert.equal(jar.held, true);
  assert.equal(f.barn.view('ann').stable.bugs.at(-1).level, 20, 'caught Lv 24 rare arrives clamped at the Lv 20 fighter level');
});
