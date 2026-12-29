import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { distance } from '../server/valley/land.js';
import {
  climbableTrees,
  rockPiles,
  CLIMB_DURATION,
  CLIMB_HAUL_DURATION,
  TREE_COOLDOWN,
  MAX_ROCKS,
  ROCK_REGEN_SECONDS,
  ROCK_GUARD_MAX_PULL,
} from '../server/valley/treeRocks.js';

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
    advance(sec) {
      const steps = Math.round(sec / 0.05);
      for (let i = 0; i < steps; i++) {
        clock += 50;
        world.step();
      }
    },
  };
}

function placeBesideTree(p, tr) {
  p.x = tr.x + tr.r + 1.2;
  p.z = tr.z;
  p.safe = false;
}

test('climbable tree: climb ~1s -> perched, partner follows, blocks mining, cooldown on climb down', () => {
  const { world, p, advance } = makeWorld();
  const tr = climbableTrees[0];
  assert.ok(tr, 'should have climbable trees');
  placeBesideTree(p, tr);
  advance(0.1);

  const snapNear = world.snapshot(p);
  assert.equal(snapNear.tree?.nearby?.id, tr.id);

  world.action(p, { act: 'climbTree' });
  assert.equal(p.tree?.phase, 'climbing');
  advance(0.5);
  assert.equal(p.tree?.phase, 'climbing');
  assert.ok(p.altitude > 0.5 && p.altitude < tr.perchY);

  advance(CLIMB_DURATION);
  assert.equal(p.tree?.phase, 'perched');
  assert.equal(p.altitude, tr.perchY);
  assert.ok(p.partner.altitude > 2.5, 'partner perches in branches with miner');

  // Cannot move or mine while perched
  const px = p.x, pz = p.z;
  world.action(p, { act: 'move', x: 1, z: 0, yaw: 0 });
  advance(0.3);
  assert.equal(p.x, px);
  assert.equal(p.z, pz);

  world.action(p, { act: 'findAcid' });
  assert.equal(world.snapshot(p).findingAcid, false);

  // Climb down -> 20s cooldown
  world.action(p, { act: 'climbDown' });
  assert.equal(Boolean(p.tree), false);
  assert.equal(p.altitude, 0);
  const snapCd = world.snapshot(p);
  assert.ok(snapCd.tree.cooldown >= TREE_COOLDOWN - 1);

  // Spam climb immediately should be rejected
  world.action(p, { act: 'climbTree' });
  assert.equal(Boolean(p.tree), false);

  // After cooldown, can climb again
  advance(TREE_COOLDOWN + 0.5);
  world.action(p, { act: 'climbTree' });
  assert.equal(p.tree?.phase, 'climbing');
});

test('hauling acid slows climbing and mid-climb hit knocks miner off trunk', () => {
  const { world, p, advance } = makeWorld();
  const tr = climbableTrees[1];
  placeBesideTree(p, tr);
  p.acid = { value: 500, drill: false };

  world.action(p, { act: 'climbTree' });
  assert.equal(p.tree?.phase, 'climbing');
  advance(CLIMB_DURATION + 0.05);
  assert.equal(p.tree?.phase, 'climbing', 'acid canister slows climb past base 1.0s');

  // Simulate hit before reaching branches
  p.hp -= 20;
  advance(0.1);
  assert.equal(p.tree, null, 'hit during climb interrupts and drops miner');
  assert.equal(p.altitude, 0);

  // Retry cleanly and finish full haul duration
  advance(5.5);
  world.action(p, { act: 'climbTree' });
  advance(CLIMB_HAUL_DURATION + 0.15);
  assert.equal(p.tree?.phase, 'perched');
});

test('burned miner cannot climb trees or throw rocks', () => {
  const { world, p, h, advance } = makeWorld();
  const tr = climbableTrees[0];
  placeBesideTree(p, tr);
  p.burned = { at: world.t, x: p.x, z: p.z };
  advance(0.1);

  world.action(p, { act: 'climbTree' });
  assert.equal(Boolean(p.tree), false);

  const beforeRocks = h.rocks ?? MAX_ROCKS;
  world.action(p, { act: 'throwRock', x: p.x + 10, z: p.z });
  assert.equal(world.thrownRocks.length, 0);
  assert.equal(h.rocks ?? MAX_ROCKS, beforeRocks);
});

test('chased predator paces at base in treeWait for 8-15s then loses interest (guards return to post)', () => {
  const { world, p, advance } = makeWorld();
  const tr = climbableTrees[2];
  placeBesideTree(p, tr);
  advance(0.1);

  // Spawn a seep guard predator actively chasing the player right near the tree
  const dino = world.dinosaurs.arrive(0, 'dilophosaurus', world.t);
  dino.x = tr.x + 10;
  dino.z = tr.z + 4;
  dino.guard = true;
  dino.route = [{ x: tr.x + 25, z: tr.z + 25 }, { x: tr.x + 35, z: tr.z + 25 }];
  dino.start = world.t - 10;
  dino.target = p;
  dino.mode = 'chase';
  dino.ready = world.t - 1;
  dino.deadline = world.t + 60;

  world.action(p, { act: 'climbTree' });
  advance(CLIMB_DURATION + 0.25);
  assert.equal(p.tree?.phase, 'perched');

  // Dinosaur must enter treeWait and not harm perched player
  const hpBefore = p.hp;
  advance(1.5);
  assert.equal(dino.mode, 'treeWait');
  assert.equal(p.hp, hpBefore);

  // Advance 16 seconds so 8-15s wait timer always expires
  advance(16);
  assert.equal(dino.target, null, 'guard should lose interest after 8-15s');
  assert.equal(dino.mode, 'walk', 'guard returns to patrol rather than despawning');
  assert.equal(p.hp, hpBefore);
});

test('rocks: migration-safe default 3, regen 1/45s, pile refill, distracts patrolling predator & nuisance dino, guard leash', () => {
  const { world, p, h, advance } = makeWorld();
  // Simulate legacy save with no rocks field
  delete h.rocks;
  delete h.rockRegenAt;
  const pile = rockPiles[0];
  p.x = pile.x + 1.0;
  p.z = pile.z;
  p.safe = false;
  p.sneaking = true;
  advance(0.1);

  assert.equal(world.snapshot(p).rocks.count, MAX_ROCKS);

  // Place a patrolling wild guard 16m away with home post 16m away
  const guard = world.dinosaurs.arrive(1, 'allosaurus', world.t);
  guard.guard = true;
  guard.route = [{ x: p.x + 16, z: p.z }, { x: p.x + 24, z: p.z }];
  guard.x = p.x + 16;
  guard.z = p.z;
  guard.start = world.t - 10;

  // Throw a rock 20m away from player (north) — guard should investigate
  // Keep player sneaking during rock flight
  world.action(p, { act: 'throwRock', x: p.x, z: p.z - 20 });
  assert.equal(h.rocks, MAX_ROCKS - 1);
  advance(1.2);
  assert.equal(guard.mode, 'investigate');
  assert.ok(distance(guard.route[0], guard.interest) <= ROCK_GUARD_MAX_PULL + 0.1, 'guard stays leashed to post');

  // Test pursuit resistance: lock guard onto player, high roll resists, low roll distracts
  advance(1.7);
  guard.x = p.x + 18;
  guard.z = p.z;
  guard.target = p;
  guard.mode = 'alert';
  guard.ready = world.t + 5;
  guard.deadline = world.t + 60;
  guard.rest = 0;
  world.action(p, { act: 'throwRock', x: p.x - 8, z: p.z, _testRoll: 0.95 });
  advance(1.0);
  assert.equal(guard.target, p, 'pursuing predator resists rock on high roll');

  advance(1.7);
  guard.x = p.x + 14;
  guard.z = p.z;
  guard.mode = 'alert';
  guard.ready = world.t + 5;
  world.action(p, { act: 'throwRock', x: p.x - 6, z: p.z, _testRoll: 0.02 });
  advance(1.2);
  assert.equal(guard.target, null, 'pursuing predator can rarely be distracted on low roll');
  assert.equal(guard.mode, 'investigate');
  assert.equal(h.rocks, 0);

  // Pile pickup refills to 3
  world.action(p, { act: 'pickupRocks' });
  assert.equal(h.rocks, MAX_ROCKS);

  // Send guard away so it doesn't eat the test miner during the 45s regen wait
  world.dinosaurs.visits.clear();
  // Throw 1 and test 45s auto-regen
  advance(1.7);
  world.action(p, { act: 'throwRock', x: p.x + 10, z: p.z });
  assert.equal(h.rocks, MAX_ROCKS - 1);
  advance(ROCK_REGEN_SECONDS + 0.5);
  assert.equal(h.rocks, MAX_ROCKS, 'auto-regenerates 1 rock after 45s');

  // Nuisance dino lure test
  const nd = world.nuisanceDinos.dinos[0];
  p.x = nd.x + 12;
  p.z = nd.z;
  p.sneaking = true;
  advance(0.1);
  world.action(p, { act: 'throwRock', x: nd.x - 10, z: nd.z });
  advance(1.2);
  assert.ok(nd.lured, 'nuisance dino is lured toward landed rock');
});
