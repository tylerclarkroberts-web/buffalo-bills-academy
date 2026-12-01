// A life-size standing billboard for a tunnel guide: person height, feet on the floor,
// scaled by perspective like a real figure in the corridor. Optional `sprite` URL; otherwise
// a quiet silhouette. Art-agnostic — a private overlay supplies any real portrait.
import * as THREE from 'three';

export const LIFE_HEIGHT = 1.68; // metres: a standing person in the 2.6 m tunnels (EYE is 1.35)
export const LIFE_ASPECT = 0.48; // width / height of the billboard
/** When the Heeshee clutches a life-size guide, shrink it to fist scale (ordinary bugs stay ~1.35). */
export const CLUTCH_SCALE = 0.22;
/** Walk bounce, metres, only while it is moving. */
export const WALK_BOB = 0.02;

export function lifesizeSize(height = LIFE_HEIGHT, aspect = LIFE_ASPECT) {
  const h = Number(height) > 0 ? Number(height) : LIFE_HEIGHT;
  const a = Number(aspect) > 0 ? Number(aspect) : LIFE_ASPECT;
  return { width: h * a, height: h };
}

/** Y of the group (feet on the floor) and whether the mesh should face the camera. */
export function lifesizePose({ moving = false, reduce = false, phase = 0, down = false } = {}) {
  const bob = !reduce && moving && !down ? Math.sin(phase) * WALK_BOB : 0;
  return { y: down ? 0.02 : bob, billboard: true, lean: down ? 0.35 : 0 };
}

function silhouetteTexture(w, h) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 512);
  x.fillStyle = 'rgba(16, 10, 6, 0.8)';
  x.beginPath(); x.ellipse(128, 500, 72, 14, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#2a2218';
  x.beginPath(); x.ellipse(128, 200, 46, 90, 0, 0, Math.PI * 2); x.fill();
  x.fillRect(86, 210, 84, 230);
  x.beginPath(); x.arc(128, 118, 40, 0, Math.PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function buildLifesizeGuide({ sprite = null, height = LIFE_HEIGHT, aspect = LIFE_ASPECT } = {}) {
  const { width: w, height: h } = lifesizeSize(height, aspect);
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    map: silhouetteTexture(w, h),
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    fog: false, // stay readable at the far end of a corridor
    color: new THREE.Color(0xd8c4a0),
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.y = h / 2; // feet at group origin
  mesh.renderOrder = 6;
  group.add(mesh);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(w * 0.42, 28),
    new THREE.MeshBasicMaterial({ color: 0x020100, transparent: true, opacity: 0.55, depthWrite: false, fog: false }),
  );
  shadow.renderOrder = 5;
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.04, 0.016, 0.06);
  shadow.scale.set(1.15, 0.58, 1);
  group.add(shadow);

  const glow = new THREE.PointLight(0xffd090, 0.38, 3.2);
  glow.position.set(0.15, h * 0.62, 0.35);
  group.add(glow);

  if (sprite && typeof THREE.TextureLoader === 'function') {
    const loader = new THREE.TextureLoader();
    loader.load(sprite, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      const old = mat.map;
      mat.map = tex;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
      old?.dispose?.();
    }, undefined, () => { /* keep the silhouette */ });
  }

  return {
    group, mesh, glow, lifesize: true, height: h,
    dispose() {
      mat.map?.dispose?.();
      mat.dispose();
      mesh.geometry.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}
