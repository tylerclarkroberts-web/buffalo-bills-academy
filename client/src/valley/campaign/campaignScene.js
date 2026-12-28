import * as THREE from 'three';

const STATE_COLORS = {
  patrol: 0x56c79a,
  suspicious: 0xf2c14e,
  spotted: 0xe35246,
  shooed: 0x6b7c88,
};

function makeConeMesh(halfAngle) {
  // Unit-radius fan lying flat on XZ pointing along -Z (yaw = 0 faces -Z in Valley)
  const segs = 14;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= segs; i++) {
    const a = -halfAngle + (i / segs) * (halfAngle * 2);
    shape.lineTo(Math.sin(a), Math.cos(a));
  }
  shape.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: STATE_COLORS.patrol,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

function makeDinoGroup(d) {
  const g = new THREE.Group();
  const s = d.scale || 1;
  const bodyMat = new THREE.MeshStandardMaterial({ color: d.color || '#e69b42', roughness: 0.72 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45 * s, 1.15 * s, 5, 8), bodyMat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 1.05 * s;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48 * s, 0.42 * s, 0.85 * s), bodyMat);
  head.position.set(0, 1.55 * s, -0.92 * s);
  g.add(head);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.26 * s, 1.45 * s, 6), bodyMat);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 1.08 * s, 1.35 * s);
  g.add(tail);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 6, 6), eyeMat);
  eyeL.position.set(-0.22 * s, 1.64 * s, -1.05 * s);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.22 * s;
  g.add(eyeL, eyeR);

  // Visible sight cone & hearing awareness ring on the ground
  const cone = makeConeMesh(d.sightHalfAngle || 0.7);
  cone.position.y = 0.14;
  g.add(cone);

  const ringGeo = new THREE.RingGeometry(0.92, 1.0, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: STATE_COLORS.patrol,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.12;
  g.add(ring);

  // Floating status indicator (? / ! gem above head)
  const alertGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28 * s, 0),
    new THREE.MeshBasicMaterial({ color: STATE_COLORS.suspicious })
  );
  alertGem.position.set(0, 2.55 * s, 0);
  alertGem.visible = false;
  g.add(alertGem);

  g.userData = { cone, ring, alertGem, body };
  return g;
}

function makeNpcGroup(npc) {
  const g = new THREE.Group();
  const accent = new THREE.Color(npc.accent || '#e8b34a');
  const cloak = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.44, 1.4, 8),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.65 })
  );
  cloak.position.y = 0.7;
  g.add(cloak);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xebd2b4, roughness: 0.7 })
  );
  head.position.y = 1.62;
  g.add(head);

  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  beacon.position.y = 2.35;
  g.add(beacon);

  g.userData = { beacon };
  return g;
}

function makeRuneGroup() {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: 0x4de6c2,
      emissive: 0x1a8f74,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  slab.position.y = 1.15;
  g.add(slab);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.75, 20),
    new THREE.MeshBasicMaterial({ color: 0x62f2d2, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.14;
  g.add(halo);

  g.userData = { slab, halo };
  return g;
}

function makeObjectiveGroup() {
  const g = new THREE.Group();
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.65, 0.8),
    new THREE.MeshStandardMaterial({
      color: 0xe6b550,
      emissive: 0x6b4b12,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    })
  );
  crate.position.y = 0.45;
  g.add(crate);
  return g;
}

export function createCampaignLayer(scene, floor) {
  const root = new THREE.Group();
  scene.add(root);

  const dinos = new Map();
  const npcs = new Map();
  const runes = new Map();
  const objs = new Map();

  function syncMap(map, items, factory, updateItem) {
    const seen = new Set();
    for (const item of items || []) {
      seen.add(item.id);
      let mesh = map.get(item.id);
      if (!mesh) {
        mesh = factory(item);
        map.set(item.id, mesh);
        root.add(mesh);
      }
      updateItem(mesh, item);
    }
    for (const [id, mesh] of map) {
      if (!seen.has(id)) {
        root.remove(mesh);
        map.delete(id);
      }
    }
  }

  return {
    update(campaign, time) {
      if (!campaign) {
        root.visible = false;
        return;
      }
      root.visible = true;

      syncMap(dinos, campaign.nuisanceDinos, makeDinoGroup, (g, d) => {
        const y = floor(d.x, d.z);
        g.position.set(d.x, y, d.z);
        g.rotation.y = -d.yaw;
        const color = STATE_COLORS[d.state] || STATE_COLORS.patrol;
        const { cone, ring, alertGem } = g.userData;
        cone.scale.set(d.sightRange, 1, d.sightRange);
        cone.material.color.setHex(color);
        cone.material.opacity = d.state === 'spotted' ? 0.42 : d.state === 'suspicious' ? 0.34 : 0.2;
        ring.scale.set(d.hearingRange, 1, d.hearingRange);
        ring.material.color.setHex(color);
        alertGem.visible = d.state === 'suspicious' || d.state === 'spotted';
        if (alertGem.visible) {
          alertGem.material.color.setHex(color);
          alertGem.rotation.y = time * 4;
          alertGem.position.y = 2.55 * (d.scale || 1) + Math.sin(time * 7) * 0.16;
        }
      });

      syncMap(npcs, campaign.npcs, makeNpcGroup, (g, n) => {
        g.position.set(n.x, floor(n.x, n.z), n.z);
        g.userData.beacon.rotation.y = time * 2.2;
        g.userData.beacon.position.y = 2.35 + Math.sin(time * 3.1) * 0.12;
      });

      syncMap(runes, campaign.worldRunes, makeRuneGroup, (g, r) => {
        g.position.set(r.x, floor(r.x, r.z), r.z);
        g.userData.slab.rotation.y = time * 2.5;
        g.userData.slab.position.y = 1.15 + Math.sin(time * 3.6) * 0.18;
      });

      syncMap(objs, campaign.objectives, makeObjectiveGroup, (g, o) => {
        g.position.set(o.x, floor(o.x, o.z), o.z);
        g.rotation.y = time * 0.9;
      });
    },
    dispose() {
      scene.remove(root);
    },
  };
}
