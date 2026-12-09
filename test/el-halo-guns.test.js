import test from 'node:test';
import assert from 'node:assert/strict';
import { makeViewModels, makeWeaponDisplay, makePickup, makeThirdPersonGun, makePlayerModel } from '../client/src/mines/elhalo/models.js';
import { GUN_MESHES } from '../client/src/mines/elhalo/gunMeshes.js';
import { WEAPON_IDS } from '../server/elhalo/rules.js';

const hasHandNode = (root) => {
  let found = false;
  root.traverse((o) => { if (o.userData?.isHand || o.userData?.reloadOnly) found = true; });
  return found;
};

test('El Halo guns: every baked model builds in our colours, its muzzle where the flash goes', () => {
  const vm = makeViewModels(); // throws if a material in the pack has no colour of ours
  const baked = Object.keys(GUN_MESHES).filter((id) => vm.guns[id]);
  assert.equal(baked.length, 7);
  for (const id of baked) {
    const g = vm.guns[id].children[0].geometry; g.computeBoundingBox();
    assert.equal(g.attributes.color.count, g.attributes.position.count, id);
    assert.ok(g.attributes.position.count / 3 > 1500, `${id} is the model, not a stand-in`);
    assert.ok(Math.abs(g.boundingBox.min.z - vm.muzzle[id].z) < 0.01, `${id}: the muzzle is the front of the gun`);
  }
  assert.ok(vm.parts.escopeta.pump && vm.parts.francotirador.bolt, 'the pump and the bolt still move by themselves');
});

test('El Halo guns: all 13 viewmodels have gauntlets, articulated parts, slash/throw rigs, and strip hands for world displays', () => {
  const vm = makeViewModels();
  assert.ok(vm.slashArc && vm.slashMat && vm.throwRig?.isGroup && vm.throwRig.userData?.frag && vm.throwRig.userData?.sticky);
  assert.ok(vm.parts.laser.fins.userData?.left && vm.parts.laser.fins.userData?.right);
  assert.equal(vm.parts.agujas.crystals.userData?.needles?.length, 8);
  const expectedParts = {
    pistol: ['slide', 'mag'],
    rifle: ['mag', 'handle'],
    chispas: ['upper', 'lower', 'cell'],
    agujas: ['cell', 'crystals'],
    rafaga: ['mag', 'handle'],
    escopeta: ['pump', 'shell'],
    escopetita: ['latch', 'shell'],
    francotirador: ['bolt', 'mag'],
    machete: ['blade', 'core'],
    laser: ['cell', 'fins', 'core'],
    cohetes: ['mag', 'handle'],
    martillo: ['head', 'core'],
    torreta: ['barrel', 'belt'],
  };
  for (const id of WEAPON_IDS) {
    assert.ok(vm.guns[id], `${id} viewmodel exists`);
    assert.ok(vm.parts[id]?.rightHand?.userData?.isHand, `${id} right gauntlet`);
    assert.ok(vm.parts[id]?.leftHand?.userData?.isHand, `${id} left gauntlet`);
    for (const k of expectedParts[id]) assert.ok(vm.parts[id][k], `${id} articulated part ${k}`);
    const disp = makeWeaponDisplay(id);
    assert.ok(!hasHandNode(disp), `${id} truck display strips first-person hands`);
    const pick = makePickup('weapon', id);
    assert.ok(!hasHandNode(pick), `${id} ground pickup strips first-person hands`);
    const tp = makeThirdPersonGun(id);
    assert.equal(tp.userData?.shared, true, `${id} third-person gun is marked shared`);
    assert.ok(tp.children.length > 0, `${id} third-person gun has meshes`);
  }
  const pm = makePlayerModel(0, null);
  assert.ok(pm.gunMount && pm.arms[1].children.includes(pm.gunMount), 'player model mounts equipped weapons on right forearm');
});
