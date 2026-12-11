// Interactive bug battles: Assassin's Creed level curve (AI vs skilled human coach), rarity/chemistry/evolution
// differentiation, odds parity for signatures & Grit Surge, safe forfeit without fainting, and HP visibility.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { xpFor } from '../server/engine/creatures.js';
import { startBout, stepBout, simulateBout, moveStates, odds, GRIT_MAX } from '../server/engine/bout.js';
import { evoPerkFor } from '../server/engine/bug-combat.js';
import { FIGHT } from '../server/fights.js';
import { describeTurn } from '../server/turnCopy.js';
import { waitingMessage } from '../server/slack.js';
import { planBout, drawBout, verdictLine } from '../client/src/barn/boutFx.js';
import { donorPreview, consentFor } from '../client/src/bugcenter/script.js';

const cents = (x) => Math.round(x * 100) / 100;

function simulateCoach(a, b, seeds = 200) {
  let wins = 0;
  for (let i = 0; i < seeds; i++) {
    const S = startBout(a, b, `ac:${i}`);
    while (!S.over) {
      const s = S.side[0], st = moveStates(S, 0);
      const o = odds(S, 0);
      const atkMoves = s.moves.filter((m) => m.unlocked && !st[m.id].blocked && !m.still);
      const bestAtk = atkMoves.sort((x, y) => ((o[y.id]?.dmg?.[1] || 0) * (o[y.id]?.hit || 0) - (o[x.id]?.dmg?.[1] || 0) * (o[x.id]?.hit || 0)))[0];
      const heal = s.moves.find((m) => m.unlocked && m.effect === 'heal' && !st[m.id].blocked);
      let choice;
      if (s.grit >= GRIT_MAX && S.hp[0] < S.maxHp[0] * 0.55 && heal) choice = `surge:${heal.id}`;
      else if (s.grit >= GRIT_MAX && bestAtk) choice = `surge:${bestAtk.id}`;
      else if (S.hp[0] < S.maxHp[0] * 0.4 && heal) choice = heal.id;
      else choice = bestAtk?.id;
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

test('level curve: Lv 5 auto struggles against Lv 10, while coverage and hand picks swing upsets', () => {
  const brawler5 = { species: 'lamprima', name: 'Five', level: 5 };
  const brawler10 = { species: 'manticora', name: 'Ten', level: 10 };
  const shell5 = { species: 'eupholus', name: 'ShellFive', level: 5 };
  const shell10 = { species: 'heteropteryx', name: 'ShellTen', level: 10 };
  const flier10 = { species: 'phrictus', name: 'FlierTen', level: 10 };

  assert.ok(simulateAuto(brawler5, brawler10) < 0.08, 'AI Lv 5 rarely beats Lv 10 Rare');
  assert.ok(simulateAuto(shell5, shell10) < 0.12, 'AI Lv 5 shell rarely beats Lv 10 shell');
  assert.ok(simulateAuto(brawler10, brawler5) > 0.92, 'AI Lv 10 dominates Lv 5');

  const neutralCoach = simulateCoach(shell5, shell10);
  const edgeCoach = simulateCoach(brawler5, shell10);
  const weakCoach = simulateCoach(brawler5, flier10);

  assert.ok(edgeCoach > neutralCoach && edgeCoach >= 0.15, `type advantage helps punch up (${edgeCoach} vs ${neutralCoach})`);
  assert.ok(weakCoach <= edgeCoach, `type disadvantage punishes punching up (${weakCoach} vs ${edgeCoach})`);
});

test('signatures, Priority +2/+1/SPD ordering, Grit Surge and Stage III Splice match odds() cleanly', () => {
  assert.equal(evoPerkFor({ evo: 0, species: 'lamprima' }), null, 'no invisible Stage I/II perk text');
  assert.equal(evoPerkFor({ evo: 1, species: 'lamprima' }), null, 'no invisible Stage II perk text');
  assert.equal(evoPerkFor({ evo: 2, donorSpecies: 'dytiscus', species: 'lamprima' })?.donorType, 'water');
  assert.equal(evoPerkFor({ evo: 2, species: 'lamprima' })?.name, 'Reinforced Frame');

  // Verify Priority ordering: +2 Clam Up acts before Priority 0 even when slower
  const slowParry = startBout({ species: 'eupholus', name: 'SlowParry', level: 10, plain: true }, { species: 'manticora', name: 'Fast', level: 10, plain: true }, 'prio:1');
  const parryEvs = stepBout(slowParry, 'signature', 'basic');
  assert.equal(parryEvs.find((e) => e.type === 'move' && e.by === 0)?.effect, 'clam');
  assert.equal(parryEvs.indexOf(parryEvs.find((e) => e.by === 0)) < parryEvs.indexOf(parryEvs.find((e) => e.by === 1)), true, 'Priority +2 outspeeds faster basic');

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
      const prev = [...S.hp];
      const shown = odds(S, 0);
      const surgeShown = S.side[0].grit >= GRIT_MAX ? odds(S, 0, { surge: true }) : null;
      const movePool = S.side[0].moves.filter((m) => m.unlocked).map((m) => m.id);
      let pick = movePool[(S.round + n) % movePool.length];
      const pickMove = S.side[0].moves.find((m) => m.id === pick);
      if (surgeShown && (!pickMove.still || pickMove.effect === 'heal')) pick = `surge:${pick}`;
      const expected = (pick.startsWith('surge:') ? surgeShown?.[pick.slice(6)] : shown[pick]);
      const events = stepBout(S, pick);
      for (const ev of events) {
        if (ev.type === 'move' && !ev.skipped && S.side[ev.by].t !== 'onymacris' && S.side[ev.by].t !== 'pseudocreobotra') {
          assert.ok(ev.hp[ev.by] <= Math.min(S.maxHp[ev.by], prev[ev.by] + (ev.healed || 0)) + 1, 'self HP bounded');
        }
        prev[0] = ev.hp[0]; prev[1] = ev.hp[1];
      }
      const firstAct = events.find((e) => e.type === 'move');
      if (firstAct?.by === 0 && !firstAct.skipped && !firstAct.bounced && !firstAct.parried && !events.some((e) => e.by === 1 && e.effect === 'dead') && expected && pick.replace(/^surge:/, '') === firstAct.moveId && !firstAct.critical && !['onymacris', 'deroplatys', 'pheropsophus', 'menacanthus'].includes(S.side[1].t)) {
        if (firstAct.effect === 'heal' && S.side[0].t !== 'onymacris') assert.equal(firstAct.healed, expected.heal);
        else if (firstAct.hit && expected.dmg && firstAct.dmg) {
          assert.ok(firstAct.dmg >= expected.dmg[0] && firstAct.dmg <= expected.dmg[1], `${firstAct.moveId}: ${firstAct.dmg} outside ${expected.dmg}`);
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

test('PvP simultaneous blind lock-in: hidden enemy choice, foeReady indicator, and dual-lock advance', async (t) => {
  const f = await appFixture(t);
  const host = await f.login('PvpHost'), guest = await f.login('PvpGuest');
  f.hatch(host.id, 10, 'empusa');
  f.hatch(guest.id, 10, 'lamprima');
  const post = await host.api('POST', '/api/barn/bouts', { stake: 0 });
  const id = post.body.openBout.id;
  await guest.api('POST', `/api/barn/bouts/${id}/join`, { risk: 0 });

  const hInit = (await host.api('GET', `/api/barn/fight?id=${id}&turn=1`)).body.fight;
  const gInit = (await guest.api('GET', `/api/barn/fight?id=${id}&turn=1`)).body.fight;
  assert.equal(hInit.foeWatched, true);
  assert.equal(gInit.foeSteers, true, 'both have the fight open, so each round waits for both picks');
  assert.equal(hInit.bluff, undefined);
  assert.equal(hInit.intent, undefined);
  assert.equal(gInit.foeReady, false);

  f.clock.now += FIGHT.animIntroMs + 50;
  // Host locks 'basic' — Guest sees foeReady without seeing Host's move, and round does not advance until Guest also locks!
  const hLock = await host.api('POST', `/api/barn/fight/${id}/moves`, { moves: ['basic'], act: true });
  assert.equal(hLock.status, 200);
  assert.equal(hLock.body.fight.locked, true);
  const gMid = (await guest.api('GET', `/api/barn/fight?id=${id}&turn=1`)).body.fight;
  assert.equal(gMid.foeReady, true, 'guest sees foe has locked in');
  assert.equal(gMid.rounds.length, 0, 'round waits until both corners lock in');
  const changed = await host.api('POST', `/api/barn/fight/${id}/moves`, { moves: [] });
  assert.equal(changed.body.fight.locked, false, 'Change: the host takes the pick back while the guest is still choosing');
  assert.equal((await guest.api('GET', `/api/barn/fight?id=${id}&turn=1`)).body.fight.foeReady, false);
  await host.api('POST', `/api/barn/fight/${id}/moves`, { moves: ['basic'], act: true });

  const gLock = await guest.api('POST', `/api/barn/fight/${id}/moves`, { moves: ['technique'], act: true });
  assert.equal(gLock.status, 200);
  assert.ok(gLock.body.fight.rounds.length >= 2, 'round resolves both corners once both lock in');
  assert.equal(gLock.body.fight.locked, false, 'next round clears lock');
});

test('a friend who has picked nudges the other owner once, only if they are not looking; open pages hear every change', async (t) => {
  const f = await appFixture(t);
  const host = await f.login('NudgeHost'), guest = await f.login('NudgeGuest');
  f.hatch(host.id, 10, 'empusa'); f.hatch(guest.id, 10, 'lamprima');
  const id = (await host.api('POST', '/api/barn/bouts', { stake: 0 })).body.openBout.id;
  await guest.api('POST', `/api/barn/bouts/${id}/join`, { risk: 0 });
  await host.api('GET', `/api/barn/fight?id=${id}&turn=1`); await guest.api('GET', `/api/barn/fight?id=${id}&turn=1`);
  const fight = f.barn.fights.get(id), guestSide = fight.players.indexOf(guest.id);
  let heard = 0; const off = f.barn.fights.listen(id, () => { heard++; });
  const waits = []; f.barn.fights.onWaiting = (fx, side) => waits.push(side);
  f.clock.now += FIGHT.animIntroMs + 50;
  await host.api('POST', `/api/barn/fight/${id}/moves`, { moves: ['basic'], act: true });
  assert.deepEqual(waits, [guestSide], 'the host picked: the round now waits on the guest');
  assert.ok(heard >= 1, 'the guest\'s open page hears it at once');
  assert.equal(f.barn.pickNudge(id, guestSide), null, 'the guest is looking at the fight: no nudge');
  f.clock.now += FIGHT.watchMs + 1000;
  const facts = f.barn.pickNudge(id, guestSide);
  assert.deepEqual([facts.toId, facts.from, facts.yours], [guest.id, 'NudgeHost', fight.fighters[guestSide].name]);
  assert.equal(f.barn.pickNudge(id, guestSide), null, 'once per pick clock');
  assert.match(describeTurn({ ...facts, game: 'barn', pick: true }).title, /NudgeHost is waiting on your pick/);
  assert.match(waitingMessage(facts, { publicUrl: 'https://x.test' }).text, /picks for itself/);
  const before = heard;
  await guest.api('POST', `/api/barn/fight/${id}/moves`, { moves: ['basic'], act: true });
  assert.ok(heard > before && fight.S.rounds.length >= 2, 'the round goes ahead and the pages hear it');
  off();
});

test('boutFx draws parry crouch, shatter, interrupt, surge, bluff, and forfeit towel without errors', (t) => {
  const context = () => new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 40 }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  class Canvas { constructor(w, h) { this.width = w; this.height = h; this.ctx = context(); } getContext() { return this.ctx; } }
  const old = globalThis.OffscreenCanvas; globalThis.OffscreenCanvas = Canvas;
  t.after(() => { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; });

  const bout = {
    id: 'fx-followups',
    reason: 'forfeit',
    result: 'lost',
    you: { species: 'empusa', name: 'Trick', level: 10 },
    them: { species: 'lamprima', name: 'Foe', level: 10 },
    maxHp: [150, 150],
    startHp: [150, 150],
    rounds: [
      { by: 0, type: 'move', effect: 'parry', moveId: 'parry', ability: 'Duck & Counter', tier: 1, hit: true, dmg: 0, healed: 0, hp: [150, 150], turn: 1, ownTurn: 1, line: 'Trick ducks.' },
      { by: 1, type: 'move', effect: 'pierce', moveId: 'capstone', ability: 'Stag Slam', tier: 4, hit: true, dmg: 35, shattered: true, bluffed: true, surged: true, healed: 12, hp: [115, 150], turn: 2, ownTurn: 1, line: 'Foe shatters parry.' },
      { by: 0, type: 'move', effect: 'interrupt', moveId: 'interrupt', ability: 'Cheap Shot', tier: 1, hit: true, dmg: 18, interrupted: 'Venom Spit', healed: 0, hp: [115, 132], turn: 3, ownTurn: 2, line: 'Trick breaks wind-up.' },
      { by: 1, type: 'move', effect: 'strike', moveId: 'basic', ability: 'Cut', tier: 0, hit: true, dmg: 8, back: 14, parried: true, healed: 0, hp: [107, 118], turn: 4, ownTurn: 2, line: 'Counter.' },
      { by: 0, type: 'move', skipped: true, forfeit: true, effect: 'strike', moveId: 'basic', ability: 'Towel', tier: 0, hit: false, dmg: 0, healed: 0, hp: [107, 118], turn: 5, ownTurn: 3, line: 'Towel thrown.' },
    ],
  };
  const plan = planBout(bout);
  assert.equal(plan.ending, 'forfeit');
  assert.equal(plan.beats[0].kind, 'parry');
  assert.match(verdictLine(bout), /towel/i);
  for (const [W, H] of [[900, 420], [330, 520]]) {
    const x = new Canvas(W, H).getContext(), fx = { parts: [], fired: new Set() };
    for (let tt = 0; tt <= plan.total + 200; tt += 50) drawBout(x, { W, H, bout, plan, t: tt, reduced: false, fx });
    assert.equal(fx.fired.size, plan.beats.filter((b) => b.kind !== 'skip').length);
    drawBout(x, { W, H, bout, plan, t: plan.total + 1, reduced: true, fx: { parts: [], fired: new Set() } });
  }
});

test('Bug Center donor Splice preview names type match without leaking stage/cap', () => {
  const splice = donorPreview('lamprima', 'dytiscus');
  assert.equal(splice.kind, 'splice');
  assert.match(splice.line, /Donor Splice \(Water\).*Brawler, Toxic, Fire/);
  const same = donorPreview('lamprima', 'manticora');
  assert.equal(same.kind, 'frame');
  assert.match(same.line, /Reinforced Frame/);
  const k = consentFor({ id: 3, name: 'Chomper', species: 'lamprima', evo: 1 }, { from: 1, to: 2, parts: true }, { id: 9, name: 'Splash', species: 'dytiscus' });
  assert.equal(k.splice.line, splice.line);
  for (const txt of [splice.short, splice.line, same.short, same.line]) {
    assert.doesNotMatch(txt, /evolv|stage|level cap/i);
  }
});
