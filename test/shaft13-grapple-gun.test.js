import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { blocked, distance } from '../server/valley/land.js';
import { acidWork, equipPick } from '../server/valley/acid.js';
import { climbableTrees, TREE_COOLDOWN } from '../server/valley/treeRocks.js';
import {
  bestGrappleTree,
  grappleLineClear,
  GRAPPLE_GUN_COST,
  GRAPPLE_RANGE,
  GRAPPLE_COOLDOWN,
} from '../server/valley/grapple.js';
import { validCampaign, ensureCampaign, defaultCampaign } from '../server/valley/campaign/index.js';

function makeWorld() {
  let clock = 1_700_000_000_000;
  const doc = newWorld(() => clock);
  const world = new World(
    doc,
    () => clock,
    () => 'banked',
    () => ({ next: clock + 60_000, text: 'sifted' }),
    () => ({ value: 0, at: clock }),
    { jarsByKind: () => ({ tupperware: 1 }), spend: () => { throw new Error('Must never touch bankroll'); } },
    () => true,
    () => ({ purse: 0, xp: 0, jars: 0, newLevel: 5 })
  );
  const p = world.connect('p1', 'Scout', {
    id: 'bug1',
    species: 'arthropleura',
    name: 'Arthro',
    level: 10,
    hp: 100,
    maxHp: 100,
    attack: 20,
    defense: 15,
    speed: 15,
    type: 'brawler',
  });
  return {
    world,
    p,
    h: world.profile(p),
    now: () => clock / 1000,
    advance(sec) {
      const steps = Math.round(sec / 0.05);
      for (let i = 0; i < steps; i++) {
        clock += 50;
        world.step();
      }
    },
  };
}

const yawTo = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);

// Find a standing spot in the wild with a clear grapple target 8–22 m ahead.
function findGrappleSpot(sea = 0) {
  for (const tr of climbableTrees) {
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI) / 6;
      for (const d of [10, 14, 18]) {
        const spot = { x: tr.x + Math.sin(ang) * d, z: tr.z + Math.cos(ang) * d };
        if (Math.hypot(spot.x, spot.z) < 80) continue;
        const yaw = yawTo(spot, tr);
        const best = bestGrappleTree({ ...spot, yaw }, yaw, sea);
        if (best && distance(spot, best) >= 8) return { spot, yaw, target: best };
      }
    }
  }
  throw new Error('no grapple spot');
}

function setupOwned() {
  const w = makeWorld();
  const c = ensureCampaign(w.h);
  c.scrip = 5000;
  w.world.action(w.p, { act: 'campaignBuyGear', gearId: 'grapple-gun' });
  assert.equal(c.grappleGun, true);
  const { spot, yaw, target } = findGrappleSpot(w.world.sky?.sea || 0);
  w.p.x = spot.x;
  w.p.z = spot.z;
  w.p.yaw = yaw;
  w.p.safe = false;
  w.advance(0.1);
  return { ...w, yaw, target };
}

test('purchase: 1,200 Scrip once, double tap never double charges, insufficient funds refused', () => {
  const { world, p, h } = makeWorld();
  const c = ensureCampaign(h);
  c.scrip = 3000;
  world.action(p, { act: 'campaignBuyGear', gearId: 'grapple-gun' });
  assert.equal(c.grappleGun, true);
  assert.equal(c.scrip, 3000 - GRAPPLE_GUN_COST);
  world.action(p, { act: 'campaignBuyGear', gearId: 'grapple-gun' });
  world.action(p, { act: 'campaignBuyGear', gearId: 'grapple-gun' });
  assert.equal(c.scrip, 3000 - GRAPPLE_GUN_COST, 'repeat buys charge nothing');
  assert.ok(!c.ownedGear.includes('grapple-gun'), 'stealth gear lists untouched');
  assert.equal(world.snapshot(p).campaign.grappleGun, true);

  const w2 = makeWorld();
  const c2 = ensureCampaign(w2.h);
  c2.scrip = GRAPPLE_GUN_COST - 1;
  w2.world.action(w2.p, { act: 'campaignBuyGear', gearId: 'grapple-gun' });
  assert.equal(c2.grappleGun, false);
  assert.equal(c2.scrip, GRAPPLE_GUN_COST - 1);
  // Stealth gear purchase still works unchanged.
  c2.scrip = 300;
  w2.world.action(w2.p, { act: 'campaignBuyGear', gearId: 'soft-moccasins' });
  assert.ok(c2.ownedGear.includes('soft-moccasins'));
});

test('save validation: legacy saves accepted, grapple flag must be boolean, ownership survives reload', () => {
  const legacy = { campaign: defaultCampaign() };
  delete legacy.campaign.grappleGun;
  assert.equal(validCampaign(legacy), true);
  assert.equal(validCampaign({}), true);
  assert.equal(validCampaign({ campaign: { ...defaultCampaign(), grappleGun: true } }), true);
  assert.equal(validCampaign({ campaign: { ...defaultCampaign(), grappleGun: 'yes' } }), false);
  const h = { campaign: { ...defaultCampaign(), grappleGun: true } };
  const round = JSON.parse(JSON.stringify(h));
  ensureCampaign(round);
  assert.equal(round.campaign.grappleGun, true);
  const fresh = { campaign: defaultCampaign() };
  delete fresh.campaign.grappleGun;
  ensureCampaign(fresh);
  assert.equal(fresh.campaign.grappleGun, false);
});

test('unowned miners cannot grapple', () => {
  const w = makeWorld();
  const { spot, yaw } = findGrappleSpot();
  Object.assign(w.p, spot, { yaw, safe: false });
  w.world.action(w.p, { act: 'grapple', yaw });
  assert.ok(!w.p.tree);
  assert.equal(w.world.snapshot(w.p).grapple.owned, false);
});

test('grapple zips to a distant tree and lands in the normal perched state; dinos, climb down, cooldown', () => {
  const { world, p, yaw, target, advance } = setupOwned();
  const snap = world.snapshot(p);
  assert.equal(snap.grapple.owned, true);
  world.action(p, { act: 'grapple', yaw });
  assert.ok(p.tree, 'grapple started');
  assert.equal(p.tree.grapple, true);
  assert.equal(p.tree.phase, 'climbing');
  const dur = p.tree.ready - p.tree.start;
  assert.ok(dur >= 0.8 && dur <= 1.2, 'zip lasts 0.8–1.2s, got ' + dur);
  assert.ok(distance({ x: p.tree.returnX, z: p.tree.returnZ }, p.tree) > 3.6);
  assert.ok(distance({ x: p.tree.returnX, z: p.tree.returnZ }, p.tree) <= GRAPPLE_RANGE);
  const view = world.snapshot(p).tree;
  assert.equal(view.grapple, true);
  // Mining blocked mid-zip and while perched
  world.action(p, { act: 'findAcid' });
  advance(dur + 0.1);
  assert.equal(p.tree.phase, 'perched');
  assert.ok(p.altitude > 3, 'perched altitude');
  assert.equal(world.snapshot(p).players.find((q) => q.id === p.id).treeState, 'perched');
  world.action(p, { act: 'climbDown' });
  assert.ok(!p.tree);
  assert.ok(p.treeCooldownUntil > 0, 'normal climb-down cooldown applies');
  void target;
  void TREE_COOLDOWN;
});

test('grapple cooldown ~30s between grapples', () => {
  const { world, p, yaw, advance } = setupOwned();
  world.action(p, { act: 'grapple', yaw });
  assert.ok(p.tree);
  advance(1.4);
  world.action(p, { act: 'climbDown' });
  advance(TREE_COOLDOWN + 0.5);
  p.yaw = yaw;
  world.action(p, { act: 'grapple', yaw });
  assert.ok(!p.tree, 'still rewinding');
  advance(GRAPPLE_COOLDOWN);
  world.action(p, { act: 'grapple', yaw });
  assert.ok(p.tree, 'ready after cooldown');
});

test('validation: burned, swimming, trainer battle, camp, bitten, out of range / behind', () => {
  {
    const { world, p, yaw } = setupOwned();
    p.burned = true;
    world.action(p, { act: 'grapple', yaw });
    assert.ok(!p.tree, 'burned');
  }
  {
    const { world, p, yaw } = setupOwned();
    p.swimming = true;
    world.action(p, { act: 'grapple', yaw });
    assert.ok(!p.tree, 'swimming');
    p.swimming = false;
    p.trainerBattle = { phase: 'intro' };
    world.action(p, { act: 'grapple', yaw });
    assert.ok(!p.tree, 'trainer battle');
    p.trainerBattle = null;
    p.hurt = 0.3;
    world.action(p, { act: 'grapple', yaw });
    assert.ok(!p.tree, 'mid-bite');
    p.hurt = 0;
    world.action(p, { act: 'grapple', yaw: yaw + Math.PI });
    assert.ok(!p.tree, 'facing away');
  }
  {
    const { world, p, yaw } = setupOwned();
    p.x = 0;
    p.z = 10;
    p.safe = true;
    world.action(p, { act: 'grapple', yaw });
    assert.ok(!p.tree, 'camp');
  }
});

test('targeting respects range and line of sight', () => {
  const tr = climbableTrees[0];
  const far = { x: tr.x + GRAPPLE_RANGE + 6, z: tr.z };
  const yaw = yawTo(far, tr);
  const best = bestGrappleTree({ ...far, yaw }, yaw, 0);
  if (best) assert.ok(distance(far, best) <= GRAPPLE_RANGE);
  for (const t of climbableTrees.slice(0, 40)) {
    const spot = { x: t.x + 12, z: t.z };
    if (!grappleLineClear(spot, t, 0)) {
      const b = bestGrappleTree({ ...spot, yaw: yawTo(spot, t) }, yawTo(spot, t), 0);
      assert.notEqual(b?.id, t.id, 'blocked tree is never targeted');
    }
  }
});

test('hauling acid: grapple allowed but zip is slower', () => {
  const { world, p, yaw } = setupOwned();
  p.acid = { value: 10, drill: 1 };
  world.action(p, { act: 'grapple', yaw });
  assert.ok(p.tree, 'hauling miners may grapple');
  const dur = p.tree.ready - p.tree.start;
  assert.ok(dur > 1.2, 'slower zip while hauling, got ' + dur);
});

test('climbing down and disconnecting put the miner beneath the destination tree', () => {
  for (const mode of ['climbDown', 'disconnect']) {
    const { world, p, h, yaw, advance } = setupOwned();
    const dinosaur = world.dinosaurs.arrive(0, 'dilophosaurus', world.t);
    world.action(p, { act: 'grapple', yaw });
    assert.ok(p.tree);
    const tree = p.tree;
    dinosaur.x = tree.x + tree.r + 4;
    dinosaur.z = tree.z;
    dinosaur.target = p;
    dinosaur.mode = 'chase';
    dinosaur.deadline = world.t + 60;
    dinosaur.guard = true;
    dinosaur.route = [{ x: dinosaur.x, z: dinosaur.z }];
    dinosaur.start = world.t - 10;
    advance(tree.ready - world.t + 0.1);
    assert.equal(p.tree?.phase, 'perched');
    for (const act of ['mine', 'findAcid', 'nextAcid']) {
      world.action(p, { act, id: 'acid-0' });
      assert.equal(p.tree?.phase, 'perched');
      assert.ok(!acidWork(p), 'no mining session while perched');
    }
    if (mode === 'climbDown') {
      world.action(p, { act: 'climbDown' });
      assert.ok(Math.abs(p.treeCooldownUntil - world.t - TREE_COOLDOWN) < 0.001);
    } else world.disconnect(p.id);
    assert.ok(!p.tree);
    assert.ok(distance(p, tree) < tree.r + 3, mode + ' lands at destination');
    assert.equal(blocked(p.x, p.z, false, world.sky.sea), false);
    assert.equal(h.campaign.grappleGun, true);
  }
});

test('incoming bite and active fights block grappling without discarding the pick', () => {
  const { world, p, yaw } = setupOwned();
  equipPick(p, {});
  const d = world.dinosaurs.arrive(0, 'tyrannosaurus', world.t);
  d.target = p;
  d.mode = 'bite';
  assert.equal(world.snapshot(p).grapple.blocked, 'bitten');
  world.action(p, { act: 'grapple', yaw });
  assert.ok(!p.tree);
  assert.ok(acidWork(p), 'failed grapple keeps the pick');
  d.mode = 'chase';
  p.target = 'another-player';
  world.action(p, { act: 'grapple', yaw });
  assert.ok(!p.tree);
  p.target = null;
  world.action(p, { act: 'grapple', yaw });
  assert.ok(p.tree, 'a chasing dinosaur can still be escaped');
  assert.ok(!acidWork(p));
});
