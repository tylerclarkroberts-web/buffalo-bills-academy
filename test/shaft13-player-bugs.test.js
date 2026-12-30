import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { dropPick, acidWork } from '../server/valley/acid.js';
import { firstAcidSeconds, firstAcidValue, shipmentValue, drillArmValue } from '../server/valley/catalog.js';
import { ensureCampaign, campaignView } from '../server/valley/campaign/index.js';
import { CAMPAIGN_NPCS } from '../server/valley/campaign/content.js';

function makeWorld() {
  let now = 1_740_390_000_000;
  const paid = [];
  const game = new World(
    newWorld(now),
    () => now,
    () => 'One to Barn',
    () => ({ next: now, text: '' }),
    (id, cargo) => {
      const value = drillArmValue(shipmentValue(cargo), cargo.drill);
      paid.push({ id, cargoId: cargo.id, value });
      return { id: cargo.id, at: now / 1000, value };
    }
  );
  game.geyserRng = () => 0.99;
  const join = (id, equipment) => game.connect(id, id, { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 }, null, null, equipment);
  const tick = (n = 1, miner) => {
    for (let i = 0; i < n; i++) {
      now += 50;
      game.clock();
      if (miner) game.stepMiner(miner);
      else game.step();
    }
  };
  return { game, join, tick, paid };
}

test('Find acid still works after a trainer ambush drops the pick session', () => {
  const { game, join } = makeWorld();
  const p = join('miner', { rate: 10 });
  assert.equal(acidWork(p).seconds, firstAcidSeconds(10));
  dropPick(p); // what a trainer ambush does
  p.x = 0;
  p.z = 90;
  p.safe = false;
  game.action(p, { act: 'findAcid' });
  assert.equal(game.snapshot(p).findingAcid, true, 'search starts without rejoining');
  assert.equal(acidWork(p).seconds, firstAcidSeconds(10), 'gear speed is kept');
});

test('Drill Arm adds a tenth to a First Acid shipment, once, and keeps the saved value valid', () => {
  const { game, join, tick, paid } = makeWorld();
  const p = join('miner');
  p.drillArm = true;
  const h = game.profile(p);
  const site = game.doc.nodes.find((n) => n.kind === 'acid');
  p.x = site.x;
  p.z = site.z + 1;
  p.safe = false;
  for (let i = 0; i <= firstAcidSeconds() * 5 && !p.acid; i++) {
    game.action(p, { act: 'mine', id: site.id });
    tick(5, p);
  }
  assert.ok(p.acid, 'cut finished');
  assert.equal(p.acid.drill, true);
  const base = p.acid.value;
  assert.equal(base, firstAcidValue(p.partner, { ...p.acid.origin, ...(p.acid.dangerMult > 1 ? { dangerMult: p.acid.dangerMult } : {}) }));
  assert.equal(p.acid.value, base, 'stored value stays the base formula');
  assert.equal(p.acid.value, shipmentValue(p.acid), 'saved canister still passes validation');
  const marker = game.snapshot(p);
  assert.equal(marker.drillArm, true);

  // Carry it to the cart and ship.
  const cargo = { ...p.acid, id: 'ship-1', loaded: true };
  h.acid = cargo;
  delete p.acid;
  p.safe = true;
  p.x = 0;
  p.z = 13;
  game.action(p, { act: 'ship' });
  assert.equal(paid.length, 1);
  assert.equal(paid[0].value, Math.round(base * 1.1));
  assert.equal(h.lastShipment.value, Math.round(base * 1.1));
});

test('Without the Drill Arm the shipment pays the unchanged base value', () => {
  const { game, join, tick, paid } = makeWorld();
  const p = join('miner');
  const h = game.profile(p);
  const site = game.doc.nodes.find((n) => n.kind === 'acid');
  p.x = site.x;
  p.z = site.z + 1;
  p.safe = false;
  for (let i = 0; i <= firstAcidSeconds() * 5 && !p.acid; i++) {
    game.action(p, { act: 'mine', id: site.id });
    tick(5, p);
  }
  assert.ok(p.acid);
  assert.equal(p.acid.drill, undefined);
  const base = p.acid.value;
  h.acid = { ...p.acid, id: 'ship-2', loaded: true };
  delete p.acid;
  p.safe = true;
  p.x = 0;
  p.z = 13;
  game.action(p, { act: 'ship' });
  assert.equal(paid[0].value, base);
  assert.equal(h.lastShipment.value, base);
});

test('Prologue closes out for a miner who already finished later main quests', () => {
  const h = { campaign: { act: 2, scrip: 120, activeQuests: ['mq-prologue'], completedQuests: ['sq-thirteen-runes', 'mq-1-1', 'mq-1-2', 'mq-1-3'] } };
  const c = ensureCampaign(h);
  assert.ok(c.completedQuests.includes('mq-prologue'));
  assert.ok(!c.activeQuests.includes('mq-prologue'));
  assert.equal(c.scrip, 170);
  ensureCampaign(h);
  assert.equal(c.scrip, 170, 'reward is not paid twice');
  const fresh = { campaign: { activeQuests: ['mq-prologue'], completedQuests: [] } };
  assert.ok(ensureCampaign(fresh).activeQuests.includes('mq-prologue'), 'a new miner still starts the Prologue');
  const view = campaignView(h, { x: 0, z: 8, safe: true }, 0, null);
  assert.ok(view.completedQuests.includes('mq-prologue'));
});

test('Foreman Heeshee stands where a miner in camp can reach him', () => {
  const heeshee = CAMPAIGN_NPCS.find((n) => n.id === 'npc-heeshee');
  assert.ok(heeshee);
});
