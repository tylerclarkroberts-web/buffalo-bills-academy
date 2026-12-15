import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeViewModels } from '../client/src/mines/elhalo/models.js';
import { GUN_MESHES } from '../client/src/mines/elhalo/gunMeshes.js';

test('El Halo guns: every baked model builds in our colours, its muzzle where the flash goes', () => {
  const vm = makeViewModels(); // throws if a material in the pack has no colour of ours
  const baked = Object.keys(GUN_MESHES).filter((id) => vm.guns[id]);
  assert.equal(baked.length, 7);
  for (const id of baked) {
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
