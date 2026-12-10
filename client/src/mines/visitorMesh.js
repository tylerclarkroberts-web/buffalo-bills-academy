import * as THREE from 'three';

// The visitor: bald, pale, hollow-eyed, a long black coat, arms that hang too low and fingers that go on too
// long. About 2.3 m: his head nearly scrapes the 2.6 m ceiling. Built from plain shapes; front is +z.
export function buildVisitor() {
  // the fog swallows the black coat but not the face and hands: far off, he's a pale face hanging in the dark
  const skin = new THREE.MeshLambertMaterial({ color: '#d4cfbb', emissive: '#24221a', transparent: true, fog: false });
  const coat = new THREE.MeshLambertMaterial({ color: '#0b0a0a', emissive: '#030303', transparent: true });
  const hollow = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, fog: false });
  const mats = [skin, coat, hollow];
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); g.add(m); return m; };
  const leg = new THREE.CylinderGeometry(0.045, 0.05, 0.4, 6);
  add(leg, coat, -0.09, 0.2, 0); add(leg, coat, 0.09, 0.2, 0);
  add(new THREE.CylinderGeometry(0.17, 0.36, 1.58, 10), coat, 0, 1.08, 0, 0.04); // the coat, a touch hunched
  add(new THREE.SphereGeometry(0.24, 10, 6), coat, 0, 1.84, 0.02, 0.15, 0, 0, 1.05, 0.42, 0.72); // narrow shoulders
  add(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 6), skin, 0, 1.94, 0.06, 0.5);
  const head = new THREE.Group(); head.position.set(0, 2.08, 0.1); g.add(head);
  const h = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); head.add(m); return m; };
  h(new THREE.SphereGeometry(0.15, 12, 10), skin, 0, 0.02, 0, 0, 0, 0, 0.84, 1.38, 1);           // long bald skull
  const sock = new THREE.SphereGeometry(0.034, 8, 6);
  h(sock, hollow, -0.052, 0.05, 0.128, 0, 0, 0, 1, 0.8, 0.5); h(sock, hollow, 0.052, 0.05, 0.128, 0, 0, 0, 1, 0.8, 0.5); // hollow eyes
  h(new THREE.ConeGeometry(0.02, 0.09, 5), skin, 0, -0.005, 0.15, 1.9);                          // hooked nose
  h(new THREE.BoxGeometry(0.06, 0.006, 0.01), hollow, 0, -0.07, 0.132);                          // thin mouth
  const tooth = new THREE.BoxGeometry(0.009, 0.022, 0.006);
  h(tooth, skin, -0.009, -0.082, 0.136); h(tooth, skin, 0.009, -0.082, 0.136);                   // two small pale teeth
  const ear = new THREE.ConeGeometry(0.03, 0.13, 5);
  h(ear, skin, -0.13, 0.07, -0.02, -0.5, 0, 0.5); h(ear, skin, 0.13, 0.07, -0.02, -0.5, 0, -0.5); // pointed ears
  const arm = new THREE.CylinderGeometry(0.038, 0.042, 0.52, 6);
  const fing = new THREE.CylinderGeometry(0.009, 0.013, 0.24, 4);
  const hands = [];
  for (const side of [-1, 1]) {
    add(arm, coat, side * 0.25, 1.56, 0.04, 0.08, 0, side * 0.06);
    add(arm, coat, side * 0.27, 1.1, 0.1, -0.12, 0, side * -0.03);
    const hand = new THREE.Group(); hand.position.set(side * 0.27, 0.82, 0.12); g.add(hand); hands.push(hand);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.03), skin); hand.add(palm);
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(fing, skin); f.position.set((k - 1.5) * 0.016, -0.16 - (k === 1 || k === 2 ? 0.02 : 0), 0.01 + k * 0.002); f.rotation.x = 0.12 + k * 0.03; hand.add(f); }
  }
  g.visible = false;
  return { group: g, head, hands, mats };
}
