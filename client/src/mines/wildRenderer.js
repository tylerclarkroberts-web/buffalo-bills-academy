import * as THREE from 'three';
import { walkStick } from './stickMesh.js';

// The six motes share a sphere. Each instance keeps its own colour and fade.
export function legendSparks(group) {
  const palette = ['#ff6ad5', '#ffd86a', '#7dffb0', '#6ad0ff', '#b48cff', '#ff9a5a'];
  const geometry = new THREE.SphereGeometry(.022, 6, 4);
  const colors = new THREE.InstancedBufferAttribute(new Float32Array(palette.length * 4), 4);
  colors.setUsage(THREE.DynamicDrawUsage);
  palette.forEach((hex, i) => {
    const c = new THREE.Color(hex);
    colors.setXYZW(i, c.r, c.g, c.b, 1);
  });
  geometry.setAttribute('color', colors);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  const sparks = new THREE.InstancedMesh(geometry, material, palette.length);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.frustumCulled = false; // visibility follows the enclosing bug
  group.add(sparks);
  return sparks;
}

// Three compiles a new lighting program when the number of lights changes.
// Reuse the busiest view's slots for the rest of the shift. Never ration a
// close encounter, and check light reach separately from the bug silhouette.
export function wildRenderer(scene) {
  const slots = [], bounds = new THREE.Sphere(), matrix = new THREE.Matrix4();
  let used;
  function reserve(count) {
    while (slots.length < count) {
      const light = new THREE.PointLight(0xffffff, 0);
      slots.push(light);
      scene.add(light);
    }
  }
  function illuminate(source, frustum) {
    source.visible = false;
    bounds.center.setFromMatrixPosition(source.matrixWorld);
    bounds.radius = source.distance;
    if (!frustum.intersectsSphere(bounds)) return;
    reserve(used + 1);
    const light = slots[used++];
    light.color.copy(source.color);
    light.intensity = source.intensity;
    light.distance = source.distance;
    light.decay = source.decay;
    light.position.copy(bounds.center);
    light.updateMatrixWorld();
  }
  return (wilds, frustum, now, reduce) => {
    // Prepare the common one- and two-bug encounters at clock-in.
    reserve(Math.min(2, wilds.size));
    used = 0;
    for (const wild of wilds.values()) {
      if (!wild.glow) continue; // STEEZE ignores fog
      illuminate(wild.glow, frustum);
      if (wild.stick) illuminate(wild.stick.fill, frustum);
      bounds.center.copy(wild.group.position);
      bounds.radius = wild.stick ? 2 : Math.max(1.1, wild.mesh.scale.y * .4 + .6);
      wild.group.visible = frustum.intersectsSphere(bounds);
      if (!wild.group.visible) continue;
      if (wild.stick) {
        walkStick(wild.stick, now, reduce);
        // onBeforeRender runs after the normal world-matrix pass.
        wild.stick.body.updateMatrixWorld();
      }
      const { sparks } = wild;
      if (!sparks) continue;
      const reach = wild.stick ? .55 : .26, rise = wild.stick ? 1.15 : .75;
      for (let k = 0; k < sparks.count; k++) {
        const u = reduce ? k / sparks.count : (now / 1400 + k / sparks.count) % 1;
        const angle = k * 2.4 + u * 3;
        sparks.setMatrixAt(k, matrix.makeTranslation(Math.cos(angle) * reach, .15 + u * rise, Math.sin(angle) * reach));
        sparks.geometry.attributes.color.setW(k, Math.sin(u * Math.PI));
      }
      sparks.geometry.attributes.color.needsUpdate = true;
      sparks.instanceMatrix.needsUpdate = true;
    }
    for (let i = used; i < slots.length; i++) slots[i].intensity = 0;
  };
}
