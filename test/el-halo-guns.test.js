import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeViewModels, makeThirdPersonGun, viewMuzzle } from '../client/src/mines/elhalo/models.js';
import { GUN_MESHES } from '../client/src/mines/elhalo/gunMeshes.js';

test('El Halo guns: the turret and baked models build in our colours, its muzzle where the flash goes', () => {
  const vm = makeViewModels(); // throws if a material in the pack has no colour of ours
  const baked = Object.keys(GUN_MESHES).filter((id) => vm.guns[id]);
  assert.equal(baked.length, 7);
  for (const id of [...baked,'torreta']) {
    const group = vm.guns[id];
    group.updateMatrixWorld(true);
    let tris = 0;
    const box = new THREE.Box3();
    group.traverse((c) => {
      if (!c.isMesh || c.userData?.isHand || c.userData?.reloadOnly) return;
      let p = c.parent;
      while (p && p !== group) { if (p.userData?.isHand || p.userData?.reloadOnly) return; p = p.parent; }
      const g = c.geometry;
      if (g.attributes.color) assert.equal(g.attributes.color.count, g.attributes.position.count, id);
      tris += (g.index || g.attributes.position).count / 3;
      const gBox = new THREE.Box3().setFromObject(c);
      box.union(gBox);
    });
    assert.ok(tris > 550, `${id} has full gun geometry (${tris} tris)`);
    const localMinZ = box.min.z / group.scale.z;
    assert.ok(Math.abs(localMinZ - vm.muzzle[id].z) < 0.05, `${id}: the muzzle is the front of the gun (${localMinZ.toFixed(3)} vs ${vm.muzzle[id].z})`);
  }
  assert.ok(vm.parts.escopeta.pump && vm.parts.escopetita.barrels && vm.parts.francotirador.bolt, 'pump, break-action barrels, and bolt move independently');
});

test('shots start at the animated flash through recoil, zoom and changes of aspect', () => {
  const vm = makeViewModels();
  const rig = new THREE.Group();
  rig.rotation.set(-.07, .04, -.1);
  for (const [aspect, fov, handsFov] of [[16/9,70,55], [568/320,37,55], [390/844,90,103]]) {
    const camera = new THREE.PerspectiveCamera(fov, aspect, .15, 200);
    camera.position.set(17,27,-82);
    camera.rotation.set(.65,1.4,.03,'YXZ');
    const hands = new THREE.PerspectiveCamera(handsFov, aspect, .01, 10);
    for (const [id, gun] of Object.entries(vm.guns)) {
      rig.add(gun);
      gun.position.set(.17,-.19,-.42);
      gun.rotation.set(.09, .17, -.1);
      const start = viewMuzzle(gun, vm.muzzle[id], hands, camera).project(camera);
      const flash = gun.localToWorld(vm.muzzle[id].clone()).project(hands);
      assert.ok(Math.hypot(start.x-flash.x,start.y-flash.y) < 1e-6 && Math.abs(start.z)<1, id);
    }
    const scope = viewMuzzle(null, null, hands, camera).project(camera);
    assert.ok(Math.hypot(scope.x,scope.y) < 1e-6);
  }
});

test('third-person muzzles move with the equipped model and its mount', () => {
  const vm = makeViewModels();
  const arm = new THREE.Group();
  arm.position.set(-2,1.4,11);
  arm.rotation.set(-.6,.5,.8);
  for (const id of ['rifle', 'pistol', 'cohetes', 'agujas', 'escopeta', 'laser']) {
    const holder = makeThirdPersonGun(id);
    arm.add(holder);
    const tip = holder.children[0].localToWorld(vm.muzzle[id].clone());
    assert.ok(holder.localToWorld(holder.userData.muzzle.clone()).distanceTo(tip)<1e-6, id);
  }
});

test('arsenal feeds hide whole sections in the hands without depleting other players’ guns', () => {
  const vm = makeViewModels({ detailed: true, ultra: true });
  const levels = { cuates: 5, clavadora: 9, carabina: 6, aguijon: 15, plasma: 7, haz: 8, laser: 5, acido: 5 };
  for (const [id, count] of Object.entries(levels)) {
    const body = vm.guns[id].children[0].geometry;
    const remote = makeThirdPersonGun(id).children[0].children[0].geometry;
    const original = remote.drawRange.count;
    let previous = 0;
    for (let i = 0; i <= count; i++) {
      vm.parts[id].updateAction(i / count, { magOut: 0 }, 0);
      const vertices = body.drawRange.count;
      assert.ok(vertices > previous && vertices % 3 === 0, id + ' level ' + i);
      assert.equal(remote.drawRange.count, original, id);
      previous = vertices;
    }
    assert.equal(previous, body.attributes.position.count, id);
  }
});

test('arsenal drums turn one chamber per shot and return to the axle after a reload', () => {
  const vm = makeViewModels();
  for (const [id, chambers] of Object.entries({ revolver: 6, chata: 5, trabuco: 6 })) {
    const { action, updateAction } = vm.parts[id];
    const start = action.position.clone();
    updateAction(1 - 1 / chambers, { magOut: 0 }, 0);
    assert.ok(Math.abs(action.rotation.z - 2 * Math.PI / chambers) < 1e-6, id);
    updateAction(0, { magOut: 1 }, 0);
    assert.ok(action.position.distanceTo(start) > .1, id);
    updateAction(1, { magOut: 0 }, 0);
    assert.ok(action.position.equals(start) && action.rotation.z === 0, id);
  }
});

test('the Carabina shroud and full Aguijón crystal rack leave the front of each optic clear', () => {
  const vm = makeViewModels({ detailed: true });
  for (const [id, y, z] of [['carabina', .1184, -.06], ['aguijon', .156, .01]]) {
    const gun = vm.guns[id];
    gun.scale.setScalar(1);
    gun.updateMatrixWorld(true);
    for (const x of [-.009, 0, .009]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, 0, -1));
      assert.equal(ray.intersectObject(gun.children[0]).length, 0, id);
    }
  }
});
