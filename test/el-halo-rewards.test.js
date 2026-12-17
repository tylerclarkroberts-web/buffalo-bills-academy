// EL HALO wave-clear rewards: in-match reserve top-up, RACHA SIN CAER survival streaks, wave highlights,
// milestone wardrobe unlocks (Waves 5 / 10 / 15), and once-per-day per-wave cash + modest Barn bug XP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import { ElHalo } from '../server/elhalo/index.js';
import { groundAt, rng as seeded } from '../server/elhalo/map.js';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { levelFor } from '../server/engine/creatures.js';
import { classify } from '../server/admin/report.js';

const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
const toWave = (m, n) => { m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1); assert.equal(m.wave, n); };
const finishWave = (m) => { m.emptyWave = false; m.queue = []; for (const e of m.enemies) e.dead = true; m.tick(0.1); if (m.phase === 'wave') m.tick(0.1); };

test('daily cash and bug XP scale up by wave, with modest bug XP and higher cash', () => {
  for (let w = 1; w <= 15; w++) {
    assert.ok(L.waveCash(w + 1) > L.waveCash(w), `cash increases from wave ${w} to ${w + 1}`);
    assert.ok(L.waveBugXp(w + 1) > L.waveBugXp(w), `XP increases from wave ${w} to ${w + 1}`);
    assert.ok(L.waveCash(w) > L.waveBugXp(w) * 10, `wave ${w} cash (${L.waveCash(w)}) stays much larger than modest XP (${L.waveBugXp(w)})`);
  }
  assert.equal(L.waveCash(1), 20);
  assert.equal(L.waveCash(5), 200);
  assert.equal(L.waveCash(10), 650);
  assert.equal(L.waveCash(15), 1350);
  assert.equal(L.waveBugXp(1), 1);
  assert.equal(L.waveBugXp(5), 5);
  assert.equal(L.waveBugXp(10), 10);
  assert.equal(L.waveBugXp(15), 15);
  for (const w of [5, 10, 15]) {
    assert.ok(L.waveCash(w, 'normal') < L.waveCash(w, 'heroico'), `wave ${w} normal < heroico cash`);
    assert.ok(L.waveBugXp(w, 'normal') < L.waveBugXp(w, 'heroico'), `wave ${w} normal < heroico XP`);
    assert.ok(L.waveBonus(w, 'normal') < L.waveBonus(w, 'heroico'), `wave ${w} normal < heroico pts`);
  }
  assert.deepEqual(classify('elhalo', 'El Halo: wave 3'), { source: 'elhalo', sub: 'Wave clear bonus' });
});

test('wave XP is not claimed until it is granted: no lead bug keeps it for later the same day, and a retry never pays twice', (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elhalo-xp-'));
  const clock = Date.UTC(2026, 11, 5, 20, 0, 0); // 13:00 Denver on Dec 5
  const app = createApp({ dataDir, env: { ...process.env, ELHALO_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  t.after(() => { app.shutdown?.(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const { store, accounts, barn } = app.service;
  store.players.solo = { id: 'solo', name: 'Solo', kind: 'password', login: { username: 'solo' }, createdAt: clock - 86400e3 };
  accounts.ensure(store.players.solo); store.savePlayers();
  const bank0 = store.players.solo.bankroll;

  const first = app.elhalo.claimWave('solo', 1);
  assert.equal(first.cash, L.waveCash(1));
  assert.equal(first.xp, 0, 'no lead bug to give it to');
  const again = app.elhalo.claimWave('solo', 1);
  assert.equal(again.already, false, 'the XP is still owed');
  assert.equal(again.cash, 0);
  assert.equal(store.players.solo.bankroll, bank0 + L.waveCash(1), 'and the cash is not paid twice');

  barn.adopt('solo', { wildId: 'w-solo', battleId: 'b-solo', species: 'manticora', level: 2 });
  barn.commitPen('solo', { ...structuredClone(barn.bugs('solo')[0]), xp: 10 });
  const paid = app.elhalo.claimWave('solo', 1);
  assert.equal(paid.xp, L.waveBugXp(1), 'the first bug collects what the wave owed');
  assert.equal(barn.bugs('solo')[0].xp, 10 + L.waveBugXp(1));
  assert.equal(app.elhalo.claimWave('solo', 1).already, true, 'and only once');

  // A crash between the grant and the save: the reboot sees the claim as unpaid, and the receipt stops a second grant.
  const save = app.elhalo.saveProg.bind(app.elhalo);
  let saves = 0;
  app.elhalo.saveProg = () => { if (++saves === 2) throw new Error('disk full'); save(); };
  assert.throws(() => app.elhalo.claimWave('solo', 2), /disk full/);
  const crashed = new ElHalo({ tickMs: 0, now: () => clock, store, accounts, barn });
  assert.equal(crashed.claimWave('solo', 2).xp, L.waveBugXp(2), 'the retry records the XP that was already granted');
  assert.equal(barn.bugs('solo')[0].xp, 10 + L.waveBugXp(1) + L.waveBugXp(2), 'granted once');
  assert.equal(store.players.solo.bankroll, bank0 + L.waveCash(1) + L.waveCash(2), 'and the cash is reconciled, not paid twice');
});

test('in-match wave rewards: reserve top-up, RACHA SIN CAER perks (2/4/6), highlights, and reset when downed', () => {
  const m = new Match({ rnd: seeded(19) });
  m.join('t', { name: 'T', nowMs: 0 });
  m.join('j', { name: 'J', nowMs: 0 });
  m.begin('t');
  const t = m.players.get('t'), j = m.players.get('j');
  t.x = 0; t.z = -10; t.y = groundAt(0, -10, 50);
  j.x = 4; j.z = -10; j.y = groundAt(4, -10, 50);

  // Wave 1: T lands final kill (REMATE +150), picks J up (SANTO +150), pours 2 salsas (TRAMPERO +150)
  toWave(m, 1); m.emptyWave = true;
  t.P.weapons.rifle.reserve = 10;
  j.state = 'downed'; j.until = m.t + 20; j.downedWave = true;
  j.x = t.x + 1; j.z = t.z; j.y = t.y;
  m.input('t', { p: [t.x, t.y, t.z], act: true }, 100);
  run(m, L.MATCH.reviveSecs + 0.2);
  assert.equal(j.state, 'alive');
  t.wvTraps = 2;
  const e = m.spawn('luchador'); e.x = 0; e.z = -16; e.y = groundAt(0, -16, 50);
  m.hurtEnemy(e, 9999, 'gun', t, t);
  const tPts0 = t.pts;
  m.events = [];
  finishWave(m);
  assert.equal(t.ammo, 1, 'ammo top-up awarded on clear');
  assert.ok(t.P.weapons.rifle.reserve > 10, 'weapon reserve replenished on clear');
  assert.equal(t.pts, tPts0 + L.waveBonus(1) + L.MATCH.points.highlight * 3, 'wave bonus + all 3 earned highlights');
  assert.equal(t.streak, 1);
  assert.equal(j.streak, 0, 'downed this wave so J did not gain a streak');
  assert.ok(m.events.filter((x) => x[0] === 'hi').length === 3);

  // Wave 2 clear -> T hits streak 2 (BIEN PARADO: 2.4s shield delay instead of 3.2s)
  toWave(m, 2); m.emptyWave = true; finishWave(m);
  assert.equal(t.streak, 2);
  assert.equal(L.streakTier(t.streak).id, 'parado');
  L.applyDamage(t.P, 80, m.t);
  run(m, 2.5);
  assert.ok(t.P.shield > 20, 'BIEN PARADO starts recharging before standard 3.2s delay');

  // Wave 4 clear -> T hits streak 4 (ESCUDO DE PLATA: 140 max shield)
  toWave(m, 3); m.emptyWave = true; finishWave(m);
  toWave(m, 4); m.emptyWave = true; finishWave(m);
  assert.equal(t.streak, 4);
  assert.equal(t.shMax, L.SHIELD.max + L.STREAK.plataShield);
  assert.equal(t.P.shield, t.shMax);
  assert.equal(m.personal('t').sk, 4);

  // Wave 6 clear -> T hits streak 6 (EL MEROMERO: +1 grenade cap + faster reload)
  toWave(m, 5); m.emptyWave = true; finishWave(m);
  toWave(m, 6); m.emptyWave = true; finishWave(m);
  assert.equal(t.streak, 6);
  assert.equal(t.P.nades.frag, L.GRENADES.max + 1, 'carry 4 piñatas at streak 6');
  assert.equal(L.addGrenade(t.P, 10, 'frag', L.streakTier(t.streak).extraNade), 0, 'capped at 4 piñatas');
  t.P.nades.frag = L.GRENADES.max;
  assert.equal(L.addGrenade(t.P, 10, 'frag', L.streakTier(t.streak).extraNade), 1, 'refills to 4 piñatas at streak 6');
  assert.equal(t.P.nades.frag, L.GRENADES.max + 1);
  t.P.current = 'rifle';
  t.P.weapons.rifle.mag = 1;
  t.P.weapons.rifle.reloadUntil = 0;
  assert.equal(L.startReload(t.P, 100, L.streakTier(t.streak).reloadK), true);
  assert.ok(Math.abs(t.P.weapons.rifle.reloadUntil - (100 + L.WEAPONS.rifle.reload * L.streakTier(t.streak).reloadK)) < 1e-6);

  // Friendly fire downs T -> streak resets cleanly and st0 fires
  toWave(m, 7); m.emptyWave = true; m.events = [];
  t.P.shield = 0;
  m.ff = true;   // friendly fire is off until the host turns it on; this bit is about the PVP down
  m.hurtPlayer(t, 999, { x: j.x, z: j.z }, j, 'gun');
  assert.equal(t.streak, 0);
  assert.equal(t.shMax, L.SHIELD.max);
  assert.ok(m.events.some((ev) => ev[0] === 'st0' && ev[1] === 't' && ev[2] === 6 && ev[3] === 'j'));
});

test('daily once-per-day cash and modest partner bug XP, plus milestone cosmetics across real createApp', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elhalo-rewards-'));
  let clock = Date.UTC(2026, 11, 5, 20, 0, 0); // 13:00 Denver on Dec 5
  const app = createApp({ dataDir, env: { ...process.env, ELHALO_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => {
    app.shutdown?.();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name, withBug = true) => {
    const r = await anon.post('/players', { name });
    if (withBug) app.service.barn.adopt(r.body.id, { wildId: `w-${name}`, battleId: `b-${name}`, species: 'manticora', level: 2 });
    return { ...r.body, api: client(base, r.body.token) };
  };
  const ty = await mk('Tyler', true), stray = await mk('Stray', false);
  const partner = () => app.service.barn.bugs(ty.id)[0];
  const ledger = () => (fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '').split('\n').filter(Boolean).map((l) => JSON.parse(l));

  // Park Tyler's bug right under a level-up boundary (40 * 4 = 160 XP)
  app.service.barn.commitPen(ty.id, { ...structuredClone(partner()), xp: 159 });
  const lvl0 = levelFor(159, partner().cap);

  // Join El Halo match (mark streams online) and check Wave 5/10/15 looks are initially locked
  await ty.api.post('/elhalo/join');
  await stray.api.post('/elhalo/join');
  app.elhalo.match.setOnline(ty.id, true);
  app.elhalo.match.setOnline(stray.id, true);
  assert.deepEqual((await ty.api.post('/elhalo/look', { look: [0, 4, 0, 4, 1, 0, 3] })).body.look, [0, 0, 0, 0, 1, 0, 0], 'Wave 5/10/15 cosmetics blocked before passing those waves');

  const bank0T = (await ty.api.get('/me')).body.bankroll;
  const bank0S = (await stray.api.get('/me')).body.bankroll;
  app.elhalo.match.begin(ty.id);
  const clearW = (w) => {
    const m = app.elhalo.match;
    toWave(m, w);
    m.emptyWave = false; m.queue = []; for (const e of m.enemies) e.dead = true;
    m.tick(0.1);
    if (m.phase === 'wave') m.tick(0.1);
  };

  // Clear Waves 1, 2, 3 -> escalating cash + modest XP (1, 2, 3), leveling Tyler's bug up!
  clearW(1);
  assert.equal((await ty.api.get('/me')).body.bankroll, bank0T + L.waveCash(1));
  assert.equal((await stray.api.get('/me')).body.bankroll, bank0S + L.waveCash(1), 'no bug still earns cash');
  assert.equal(partner().xp, 159 + L.waveBugXp(1));
  assert.ok(levelFor(partner().xp, partner().cap) > lvl0, 'modest XP pushed bug across level boundary');

  clearW(2);
  clearW(3);
  const expected123 = L.waveCash(1) + L.waveCash(2) + L.waveCash(3);
  const expectedXp123 = L.waveBugXp(1) + L.waveBugXp(2) + L.waveBugXp(3);
  assert.equal((await ty.api.get('/me')).body.bankroll, bank0T + expected123);
  assert.equal(partner().xp, 159 + expectedXp123);

  // Replay Waves 1 & 2 on the same Denver day -> 0 extra cash, 0 extra XP; clearing Wave 4 pays!
  clearW(1);
  clearW(2);
  assert.equal((await ty.api.get('/me')).body.bankroll, bank0T + expected123, 'same wave on same day pays once');
  assert.equal(partner().xp, 159 + expectedXp123);
  assert.ok(app.elhalo.match.events.some((e) => e[0] === 'rw' && e[1] === ty.id && e[8] === 1), 'flags already-claimed');

  clearW(4);
  assert.equal((await ty.api.get('/me')).body.bankroll, bank0T + expected123 + L.waveCash(4));
  assert.equal(partner().xp, 159 + expectedXp123 + L.waveBugXp(4));

  // Pass Waves 5, 10, 15 -> milestone cosmetics unlock and can now be saved!
  clearW(5);
  const meta5 = (await ty.api.get('/elhalo/look')).body;
  assert.equal(meta5.bestWave, 5);
  assert.deepEqual((await ty.api.post('/elhalo/look', { look: [0, 4, 0, 4, 1, 0, 3] })).body.look, [0, 4, 0, 0, 1, 0, 0], 'Wave 5 unlocks Luchador mask, Wave 10/15 still locked');

  clearW(10);
  clearW(15);
  const meta15 = (await ty.api.get('/elhalo/look')).body;
  assert.equal(meta15.bestWave, 15);
  assert.deepEqual((await ty.api.post('/elhalo/look', { look: [0, 6, 0, 4, 1, 0, 3] })).body.look, [0, 6, 0, 4, 1, 0, 3], 'all milestone looks unlocked at Wave 15');

  // Verify ledger consistency
  const elRows = ledger().filter((r) => r.p === ty.id && r.type === 'elhalo');
  assert.equal(elRows.length, 7, 'waves 1, 2, 3, 4, 5, 10, 15 recorded on ledger');
  assert.equal(elRows.at(-1).bal, app.service.store.players[ty.id].bankroll);

  // Restart / boot safety: rebooting ElHalo never double-pays, and pending crash records reconcile once
  const balBeforeRestart = app.service.store.players[ty.id].bankroll;
  const reborn = new ElHalo({ tickMs: 0, now: () => clock, store: app.service.store, accounts: app.service.accounts, barn: app.service.barn });
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeRestart);
  reborn.claimWave(ty.id, 1);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeRestart, 'restart respects daily claim');

  reborn.progDoc.pending[`${ty.id}:2026-12-05:w99`] = { pid: ty.id, wave: 99, cash: 500, tag: '2026-12-05:w99', at: clock };
  reborn.saveProg();
  const crashed = new ElHalo({ tickMs: 0, now: () => clock, store: app.service.store, accounts: app.service.accounts, barn: app.service.barn });
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeRestart + 500, 'pending claim reconciled once on boot');
  new ElHalo({ tickMs: 0, now: () => clock, store: app.service.store, accounts: app.service.accounts, barn: app.service.barn });
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeRestart + 500, 'never reconciled twice');

  // Advance clock by 24 hours (next Denver day) -> Wave 1 pays again, and difficulty upgrades pay the positive delta!
  clock += 24 * 3600e3;
  clearW(1);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeRestart + 500 + L.waveCash(1));

  // Clear Wave 5 on normal, replay normal ($0), then upgrade to heroico (heroico in full plus half of normal), replay heroico ($0);
  // then next day clear Wave 5 on heroico first, and normal after heroico still pays half its own amount
  const m = app.elhalo.match;
  m.diff = 'normal';
  const balBeforeDiff = app.service.store.players[ty.id].bankroll;
  const xpBeforeDiff = partner().xp;
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeDiff + L.waveCash(5, 'normal'));
  assert.equal(partner().xp, xpBeforeDiff + L.waveBugXp(5, 'normal'));
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeDiff + L.waveCash(5, 'normal'), 'replaying normal pays once');

  m.diff = 'heroico';
  clearW(5);
  const both = L.waveCash(5, 'heroico') + Math.round(L.waveCash(5, 'normal') / 2), bothXp = L.waveBugXp(5, 'heroico') + Math.round(L.waveBugXp(5, 'normal') / 2);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeDiff + both, 'heroico pays in full, the earlier normal keeps half');
  assert.equal(partner().xp, xpBeforeDiff + bothXp, 'and the same for bug XP');
  m.events = [];
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balBeforeDiff + both, 'replaying heroico pays nothing extra');
  assert.ok(m.events.some((e) => e[0] === 'rw' && e[1] === ty.id && e[8] === 1 && e[9] === 'heroico'));

  clock += 24 * 3600e3;
  const balHeroFirst = app.service.store.players[ty.id].bankroll;
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balHeroFirst + L.waveCash(5, 'heroico'));
  m.diff = 'normal';
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balHeroFirst + L.waveCash(5, 'heroico') + Math.round(L.waveCash(5, 'normal') / 2), 'normal after heroico still pays half');
  clearW(5);
  assert.equal(app.service.store.players[ty.id].bankroll, balHeroFirst + L.waveCash(5, 'heroico') + Math.round(L.waveCash(5, 'normal') / 2), 'and only once');
});
