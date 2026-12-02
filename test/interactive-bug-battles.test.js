// Interactive bug battles: Assassin's Creed level curve (AI vs skilled human coach), rarity/chemistry/evolution
// differentiation, odds parity for coach tactics & Grit Surge, safe forfeit without fainting, and HP visibility.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { xpFor } from '../server/engine/creatures.js';
import { startBout, stepBout, simulateBout, intentOf, cooldowns, odds, GRIT_MAX } from '../server/engine/bout.js';
import { evoPerkFor } from '../server/engine/bug-combat.js';
import { rarityPerkFor, chemistryFor } from '../server/engine/bug-types.js';

const cents = (x) => Math.round(x * 100) / 100;

function simulateCoach(a, b, seeds = 200) {
  let wins = 0;
  for (let i = 0; i < seeds; i++) {
    const S = startBout(a, b, `ac:${i}`);
    while (!S.over) {
      let choice;
      if (S.by === 0) {
        const s = S.side[0], cd = cooldowns(S, 0), fi = intentOf(S, 1);
        const atkMoves = s.moves.filter((m) => m.unlocked && cd[m.id] === 0 && !['heal', 'bounce'].includes(m.effect));
        const bestAtk = atkMoves.sort((x, y) => y.power - x.power)[0];
        const pierce = s.moves.find((m) => m.unlocked && m.effect === 'pierce' && cd[m.id] === 0);
        const heal = s.moves.find((m) => m.unlocked && m.effect === 'heal' && cd[m.id] === 0);
        if (s.grit >= GRIT_MAX && S.hp[0] < S.maxHp[0] * 0.55 && heal) choice = `surge:${heal.id}`;
        else if (s.grit >= GRIT_MAX && bestAtk) choice = `surge:${bestAtk.id}`;
        else if (fi.counters.includes('pierce') && pierce) choice = pierce.id;
        else if (fi.counters.includes('interrupt') && cd.interrupt === 0) choice = 'interrupt';
        else if (fi.counters.includes('parry') && cd.parry === 0) choice = 'parry';
        else if (S.hp[0] < S.maxHp[0] * 0.4 && heal) choice = heal.id;
        else if (cd.interrupt === 0 && fi.moveId !== 'basic' && fi.effect !== 'parry') choice = 'interrupt';
        else choice = bestAtk?.id;
      }
      stepBout(S, choice);
    }
    if (S.winner === 0) wins++;
    else if (S.winner === null) wins += 0.5;
  }
  return wins / seeds;
}

function simulateAuto(a, b, seeds = 200) {
  let wins = 0;
  for (let i = 0; i < seeds; i++) {
    const r = simulateBout(a, b, `auto:${i}`);
    if (r.winner === 0) wins++;
    else if (r.winner === null) wins += 0.5;
  }
  return wins / seeds;
}

test('level curve: AI 5v10 practically never wins, while skilled coach reads make 5v10 doable and type matchups swing it', () => {
  const brawler5 = { species: 'lamprima', name: 'Five', level: 5 };
  const brawler10 = { species: 'manticora', name: 'Ten', level: 10 };
  const shell5 = { species: 'eupholus', name: 'ShellFive', level: 5 };
  const shell10 = { species: 'onymacris', name: 'ShellTen', level: 10 };
  const flier10 = { species: 'phrictus', name: 'FlierTen', level: 10 };

  assert.ok(simulateAuto(brawler5, brawler10) < 0.03, 'AI Lv 5 practically never beats Lv 10');
  assert.ok(simulateAuto(shell5, shell10) < 0.03, 'AI Lv 5 shell practically never beats Lv 10 shell');
  assert.ok(simulateAuto(brawler10, brawler5) > 0.97, 'AI Lv 10 dominates Lv 5');

  const neutralCoach = simulateCoach(shell5, shell10);
  const edgeCoach = simulateCoach(brawler5, shell10);
  const weakCoach = simulateCoach(brawler5, flier10);

  assert.ok(neutralCoach >= 0.35 && neutralCoach <= 0.75, `neutral skilled Lv 5 vs 10 should be doable (${neutralCoach})`);
  assert.ok(edgeCoach >= neutralCoach + 0.15, `type advantage helps punch up (${edgeCoach} vs ${neutralCoach})`);
  assert.ok(weakCoach <= neutralCoach - 0.15, `type disadvantage punishes punching up (${weakCoach} vs ${neutralCoach})`);
});

test('coach moves, Grit Surge, rarity perks, chemistry and stage perks match odds() and preserve HP accounting', () => {
  for (const r of [1, 2, 3, 4]) assert.ok(rarityPerkFor(r)?.name);
  assert.ok(chemistryFor('fire')?.name && chemistryFor('water')?.name);
  assert.ok(evoPerkFor({ evo: 0, species: 'lamprima' })?.name === 'Underfoot');
  assert.ok(evoPerkFor({ evo: 1, species: 'lamprima' })?.name === 'Acid Carapace');
  assert.equal(evoPerkFor({ evo: 2, donorSpecies: 'dytiscus', species: 'lamprima' })?.donorType, 'water');

  // Verify parry, interrupt, surge:<id>, donor splice and HP delta conservation across several matchups
  const fighters = [
    { species: 'eupholus', name: 'DonorTester', level: 24, evo: 2, donorSpecies: 'dytiscus' },
    { species: 'onymacris', name: 'ShellFoe', level: 10 },
    { species: 'lamprima', name: 'Under', level: 5 },
    { species: 'megachile', name: 'RareFoe', level: 10 },
  ];
  for (let n = 0; n < fighters.length; n++) {
    const a = fighters[n], b = fighters[(n + 1) % fighters.length];
    const S = startBout(a, b, `parity:${n}`);
    S.side[0].grit = GRIT_MAX;
    while (!S.over) {
      const by = S.by, prev = [...S.hp];
      const shown = odds(S, by, { coach: true });
      const surgeShown = S.side[by].grit >= GRIT_MAX ? odds(S, by, { surge: true, coach: true }) : null;
      const movePool = [...S.side[by].moves.filter((m) => m.unlocked).map((m) => m.id), 'parry', 'interrupt'];
      let pick = movePool[(S.turn + n) % movePool.length];
      if (surgeShown && pick !== 'parry' && S.side[by].moves.find((m) => m.id === pick)?.effect !== 'bounce') pick = `surge:${pick}`;
      const expected = (pick.startsWith('surge:') ? surgeShown?.[pick.slice(6)] : shown[pick]);
      const events = stepBout(S, pick);
      for (const ev of events) {
        if (ev.type === 'move' && !ev.skipped && S.side[ev.by].t !== 'onymacris' && S.side[ev.by].t !== 'pseudocreobotra') {
          assert.equal(ev.hp[ev.by], Math.min(S.maxHp[ev.by], prev[ev.by] + (ev.healed || 0)) - (ev.back || 0), 'self HP delta conservation');
        }
        prev[0] = ev.hp[0]; prev[1] = ev.hp[1];
      }
      const act = events[0];
      if (act?.type === 'move' && !act.skipped && !act.bounced && !act.parried && expected && pick.replace(/^surge:/, '') === act.moveId && !act.critical && !['onymacris', 'deroplatys', 'pheropsophus', 'menacanthus'].includes(S.side[1 - act.by].t)) {
        if (act.effect === 'heal') assert.equal(act.healed, expected.heal);
        else if (act.effect !== 'parry' && act.effect !== 'bounce' && act.hit && expected.dmg) {
          assert.ok(act.dmg >= expected.dmg[0] && act.dmg <= expected.dmg[1], `${act.moveId}: ${act.dmg} outside ${expected.dmg}`);
        }
      }
    }
  }
});

async function appFixture(t) {
  const prefix = path.join(os.tmpdir(), 'bba-interactive-');
  const dataDir = fs.mkdtempSync(prefix), clock = { now: 1_800_000_000_000 };
  const running = createApp({ dataDir, now: () => clock.now, devLogin: true, env: { BARN_INCUBATE_MS: '1' } });
  const server = await new Promise((resolve) => { const s = running.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    running.shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    assert.ok(path.resolve(dataDir).startsWith(path.resolve(prefix)));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const login = async (name) => {
    const res = await fetch(`${base}/auth/dev`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email: `${name.toLowerCase()}@example.test` }) });
    const cookie = res.headers.get('set-cookie').split(';')[0], id = (await res.json()).id;
    const api = async (method, url, body) => { const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    return { id, api };
  };
  const hatch = (id, level, species = 'lamprima') => {
    const barn = running.service.barn;
    barn.layEgg(id); clock.now += 1; barn.view(id);
    barn.doc.pens[id].xp = xpFor(level); barn.doc.pens[id].species = species;
    barn.save();
  };
  const cash = (player) => running.service.getPlayer(player.id).bankroll;
  return { clock, barn: running.service.barn, circuit: running.service.circuit, login, hatch, cash };
}

test('forfeiting a staked bout, free turn-0 bout, and circuit gauntlet avoids knockout and pays properly', async (t) => {
  const f = await appFixture(t);
  const host = await f.login('TowelHost'), guest = await f.login('TowelGuest');
  f.hatch(host.id, 4, 'onymacris'); f.hatch(guest.id, 4, 'manticora');
  const startCash = [f.cash(host), f.cash(guest)];

  // 1. Staked Barn bout forfeit mid-fight
  const postRes = await host.api('POST', '/api/barn/bouts', { stake: 50 });
  assert.equal(postRes.status, 200);
  const boutId = postRes.body.openBout.id;
  const gBarn = await guest.api('GET', '/api/barn');
  const risk = Object.values(gBarn.body.bouts[0].terms)[0].risk;
  assert.equal((await guest.api('POST', `/api/barn/bouts/${boutId}/join`, { risk })).status, 200);

  // Play a couple turns so guest takes some chip damage before forfeiting
  const fight = f.barn.fights.get(boutId);
  fight.S.hp[1] = Math.floor(fight.S.maxHp[1] * 0.6);
  const ff = await guest.api('POST', `/api/barn/fight/${boutId}/forfeit`, {});
  assert.equal(ff.status, 200);
  assert.equal(ff.body.fight.live, false);
  assert.equal(ff.body.fight.result, 'lost');
  assert.equal(ff.body.fight.reason, 'forfeit');

  const gAfter = (await guest.api('GET', '/api/barn?seen=1')).body;
  const hAfter = (await host.api('GET', '/api/barn?seen=1')).body;
  assert.equal(gAfter.pen.fainted, false, 'forfeiting bug did not faint');
  assert.ok(gAfter.pen.hp > 0 && gAfter.pen.hp < gAfter.pen.maxHp, 'forfeiting bug kept remaining HP');
  assert.equal(gAfter.pen.lastBout.xpEarned, 0, 'forfeiting bug earns 0 XP');
  assert.ok(hAfter.pen.lastBout.xpEarned > 0, 'staked winner earns XP');
  assert.equal(f.cash(host), cents(startCash[0] + risk), 'winner took the pot');
  assert.equal(f.cash(guest), cents(startCash[1] - risk), 'forfeiter lost stake');

  // 2. Turn-0 $0 bout forfeit grants 0 XP to both sides (anti-farming)
  await host.api('POST', '/api/barn/heal', {});
  await guest.api('POST', '/api/barn/heal', {});
  const freePost = await host.api('POST', '/api/barn/bouts', { stake: 0 });
  const freeId = freePost.body.openBout.id;
  await guest.api('POST', `/api/barn/bouts/${freeId}/join`, { risk: 0 });
  await guest.api('POST', `/api/barn/fight/${freeId}/forfeit`, {});
  const hFree = (await host.api('GET', '/api/barn?seen=1')).body;
  const gFree = (await guest.api('GET', '/api/barn?seen=1')).body;
  assert.equal(hFree.pen.lastBout.xpEarned, 0, 'turn-0 $0 forfeit grants 0 XP to winner');
  assert.equal(gFree.pen.lastBout.xpEarned, 0, 'turn-0 $0 forfeit grants 0 XP to forfeiter');

  // 3. Circuit gauntlet forfeit keeps remaining HP, sets fainted=false, benches the bug from the gauntlet
  const cSolo = await f.login('CircuitTowel');
  f.hatch(cSolo.id, 4, 'lamprima');
  await cSolo.api('POST', '/api/circuit/talk', { stop: 'foff', answer: 0 });
  // Advance until Coach Pugh (leader gauntlet) or forfeit right on 'salad'
  const cFightRes = await cSolo.api('POST', '/api/circuit/fight', { stop: 'salad' });
  const cfId = cFightRes.body.live;
  const cLive = f.barn.fights.get(cfId);
  cLive.S.hp[0] = Math.floor(cLive.S.maxHp[0] * 0.5);
  const cFf = await cSolo.api('POST', `/api/barn/fight/${cfId}/forfeit`, {});
  assert.equal(cFf.status, 200);
  assert.equal(cFf.body.fight.result, 'lost');
  assert.equal(cFf.body.fight.reason, 'forfeit');
  const cBarn = (await cSolo.api('GET', '/api/barn?seen=1')).body;
  assert.equal(cBarn.pen.fainted, false, 'circuit forfeit bug does not faint');
  assert.ok(cBarn.pen.hp > 0 && cBarn.pen.hp < cBarn.pen.maxHp, 'circuit forfeit keeps remaining HP');
});

test('HP metadata is present across Barn, Ring roster/bouts/challenges, Farm, Circuit, and Trades', async (t) => {
  const f = await appFixture(t);
  const alice = await f.login('AliceHp'), bob = await f.login('BobHp');
  f.hatch(alice.id, 5, 'lamprima'); f.hatch(bob.id, 6, 'manticora');
  // Add a second bug to Alice and move it to the farm, plus damage Alice's partner slightly
  f.barn.adopt(alice.id, { wildId: 'w-hp', battleId: 'b-hp', species: 'eupholus', level: 4 });
  const extraId = f.barn.doc.bench[alice.id][0].bornAt;
  f.barn.toFarm(alice.id, extraId);
  f.barn.doc.pens[alice.id].healthLeft = 65;
  f.barn.save();

  await bob.api('POST', '/api/barn/bouts', { stake: 10 });
  const aView = (await alice.api('GET', '/api/barn')).body;
  assert.ok(aView.stable.bugs[0].hp > 0 && aView.stable.bugs[0].maxHp > 0);
  assert.equal(aView.stable.farm.length, 1);
  assert.ok(aView.stable.farm[0].hp > 0 && aView.stable.farm[0].maxHp > 0, 'farm bug includes hp/maxHp');
  assert.ok(aView.bouts[0].fighter.hp > 0 && aView.bouts[0].fighter.maxHp > 0, 'open bout fighter includes hp/maxHp');

  assert.equal((await bob.api('DELETE', `/api/barn/bouts/${aView.bouts[0].id}`)).status, 200);
  const ch = await bob.api('POST', '/api/barn/challenges', { to: alice.id, stake: 0, bug: idOf(f.barn.doc.pens[bob.id]), their: idOf(f.barn.doc.pens[alice.id]) });
  assert.equal(ch.status, 200, JSON.stringify(ch.body));
  const aRing = (await alice.api('GET', '/api/barn')).body;
  assert.ok(aRing.roster.every((r) => r.hp > 0 && r.maxHp > 0), 'roster bugs expose hp/maxHp');
  assert.ok(aRing.challenges.incoming[0]?.fromHp?.maxHp > 0 && aRing.challenges.incoming[0]?.toHp?.maxHp > 0, 'incoming challenges expose HP');

  const cView = (await alice.api('GET', '/api/circuit')).body;
  const trainStop = cView.areas[0].stops.find((s) => s.kind === 'trainer');
  assert.ok(trainStop.bugs[0].maxHp > 0, 'circuit stop enemy bugs expose maxHp');

  const trView = (await alice.api('GET', '/api/barn/trades')).body;
  assert.ok(trView.mine[0].hp > 0 && trView.mine[0].maxHp > 0, 'trade cards include hp/maxHp');
  const bobTr = trView.players.find((p) => p.id === bob.id);
  assert.ok(bobTr?.bugs[0]?.hp > 0 && bobTr?.bugs[0]?.maxHp > 0, 'partner trade cards include hp/maxHp');
});
