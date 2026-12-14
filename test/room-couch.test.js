import { test } from 'node:test';
import assert from 'node:assert/strict';
import { residentTasks } from '../client/src/room/scene-model.js';
import { defaultFurniture, defaultShelves, defaultWallDisplays, furnitureValid, furnitureRect, roomCouchScale, upgradeFurniture, wallMountsFit, ROOM_FURNITURE, ROOM_FLOOR_SCALE as S } from '../server/catalog/room.js';

test('a room saved with the square deck keeps its indoor arrangement and gets the new porch and yard', () => {
  const home = defaultFurniture(), old = { ...home,
    wardrobe: { x: 1.5, z: 0, r: 1 }, desk: { ...home.desk, off: true },
    porchChair: { x: 13.4, z: 6.57, r: 1 }, plant: { x: 8.32, z: 6.98, r: 0, off: true }, 'floor-porch': { x: 11, z: 4, r: 0 }, window: { x: 11, z: -0.53, r: 1 } };
  delete old.porchChair2;
  assert.equal(furnitureValid(old), null, 'the old deck and paddock are no longer places to stand things');
  const upgraded = upgradeFurniture(old, defaultShelves(), defaultWallDisplays(), 3);
  assert.deepEqual(upgraded.wardrobe, old.wardrobe); assert.deepEqual(upgraded.desk, old.desk);
  for (const id of Object.keys(home)) if (!ROOM_FURNITURE[id].yard && ROOM_FURNITURE[id].area !== 'porch') assert.deepEqual(upgraded[id], old[id], id);
  assert.deepEqual(upgraded.porchChair, home.porchChair); assert.deepEqual(upgraded.porchChair2, home.porchChair2);
  assert.deepEqual(upgraded.plant, { ...home.plant, off: true }, 'a plant that was put away stays put away');
  assert.deepEqual(upgraded['floor-porch'], { x: home['floor-porch'].x, z: home['floor-porch'].z, r: 0 }, 'a porch display that was out stays out');
  assert.deepEqual(upgraded.window, { ...home.window, r: 1 }, 'the wagon keeps its turn on the new lawn');
  assert.ok(furnitureValid(upgraded));
  // Rooms from the smaller floors move their outdoor things the same way.
  const older = upgradeFurniture({ wardrobe: { x: 4.54, z: -3.47, r: 0 }, window: { x: 8.2, z: -0.4, r: 0 } }, defaultShelves(), defaultWallDisplays());
  assert.deepEqual(older.window, home.window); assert.notDeepEqual(older.wardrobe, home.wardrobe);
});

test('rooms arranged on the earlier floor spread out and gain a couch only where one fits', () => {
  const k = S / Math.sqrt(1.75), old = { desk: { x: -0.73, z: -2.87, r: 0 }, wardrobe: { x: 4.54, z: -3.47, r: 0 }, window: { x: 8.2, z: -0.4, r: 0 } };
  const upgraded = upgradeFurniture(old, defaultShelves(), defaultWallDisplays());
  assert.ok(furnitureValid(upgraded));
  assert.equal(upgraded.wardrobe.x, Math.round(4.54 * k * 100) / 100);
  assert.equal(!!upgraded.couch.off, false, 'the old desk spot is taken, so the couch finds clear floor nearby');
  assert.notDeepEqual([upgraded.couch.x, upgraded.couch.z], ROOM_FURNITURE.couch.home);
  assert.deepEqual(upgradeFurniture(undefined, defaultShelves(), defaultWallDisplays()), defaultFurniture());
  const snug = upgradeFurniture({ ...old, pet: { x: -4.39, z: 1.65, r: 0 } }, defaultShelves(), defaultWallDisplays());
  assert.ok(furnitureValid(snug), 'a terrarium that was tight against the wall is nudged, not reset');
  assert.equal(snug.wardrobe.x, upgraded.wardrobe.x); assert.ok(snug.pet.x >= Math.round(-4.39 * k * 100) / 100);
  // A room saved on the 2.1x floor spreads by the smaller step and keeps its couch where it was.
  const second = upgradeFurniture({ couch: { x: -2, z: -3.5, r: 0 }, pet: { x: -3, z: 1.8, r: 1 } }, defaultShelves(), defaultWallDisplays(), 2), step = S / Math.sqrt(2.1);
  assert.deepEqual([second.couch.x, second.pet.x, second.pet.r], [Math.round(-2 * step * 100) / 100, Math.round(-3 * step * 100) / 100, 1]);
  const shelves = [{ ...defaultShelves()[0], spotId: 'back-low-left' }];
  assert.ok(wallMountsFit(shelves, defaultWallDisplays(), upgradeFurniture(undefined, shelves, defaultWallDisplays())), 'an old shelf keeps its place; the couch goes elsewhere');
});

test('asked, he can reach every room: each task has a clear walk and somewhere to settle', () => {
  const furniture = defaultFurniture(), tasks = residentTasks(furniture, defaultShelves());
  assert.deepEqual(Object.keys(tasks).sort(), ['bath', 'coffee', 'cook', 'corner', 'eat', 'nap', 'rock', 'sign', 'sit']);
  const solid = Object.keys(ROOM_FURNITURE).filter(id => !ROOM_FURNITURE[id].flat && !ROOM_FURNITURE[id].yard && !furniture[id].off).map(id => furnitureRect(id, furniture[id]));
  const inside = ([x, z], rect) => x > rect[0] && x < rect[2] && z > rect[1] && z < rect[3];
  for (const { kind, path } of Object.values(tasks)) {
    let from = [furniture.rug.x, furniture.rug.z];
    for (const to of path) {
      for (let part = 0; part <= 1; part += 0.05) {
        assert.ok(!solid.some(rect => inside([from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part], rect)), kind + ' walks round the furniture');
      }
      from = to;
    }
  }
  const inch = 1.94 * 1.4 / 71, tub = furnitureRect('tub', furniture.tub), table = furnitureRect('worktable', furniture.worktable), range = furnitureRect('range', furniture.range);
  assert.ok(inside(tasks.bath.seat, tub) && !inside(tasks.bath.path.at(-1), tub), 'he stands beside the tub and sits in it');
  assert.ok(inside(tasks.nap.seat, furnitureRect('couch', furniture.couch, roomCouchScale(furniture))), 'he lies on the couch');
  assert.ok(Math.abs(tasks.nap.facing - tasks.sit.facing) > 1, 'along it, not across it');
  assert.ok(!inside(tasks.eat.seat, table) && Math.abs(tasks.eat.seat[1] - table[1]) < 0.51 && tasks.eat.side === -1, 'the kitchen chair stands at the near long side of the worktable');
  const stove = tasks.cook.path.at(-1);
  assert.ok(Math.abs(stove[0] - furniture.range.x - 15 * inch) < 0.01 && stove[1] < range[1] && stove[1] > range[1] - 0.7, 'he cooks at the stove end of the counter');
  assert.ok(inside(tasks.rock.seat, furnitureRect('porchChair2', furniture.porchChair2)) && tasks.rock.pose === 'rock');
  assert.ok(tasks.sign.path.at(-1)[0] > 8.7 * S && tasks.sign.facing === -Math.PI / 2, 'he reads the signpost from the road side of the fence');
  // Whatever is put away or boxed in drops off the list; a turned tub is still a tub.
  const changed = { ...furniture, worktable: { ...furniture.worktable, off: true }, porchChair2: { ...furniture.porchChair2, off: true }, tub: { x: -5.5, z: -9, r: 1 } };
  assert.ok(furnitureValid(changed));
  const fewer = residentTasks(changed, defaultShelves());
  assert.deepEqual(Object.keys(fewer).sort(), ['bath', 'coffee', 'cook', 'corner', 'nap', 'sign', 'sit']);
  assert.ok(Math.abs(Math.abs(fewer.bath.facing) - Math.PI) < 1e-9 && inside(fewer.bath.seat, furnitureRect('tub', changed.tub)));
});
