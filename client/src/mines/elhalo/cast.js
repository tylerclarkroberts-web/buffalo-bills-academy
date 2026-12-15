// One indexed Blender mesh per character, shared across the wave. Only the
// bones, dye uniforms and hit flashes belong to the individual actor.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function unpack(node) {
  const { geometry: g, userData: { pivots } } = node;
  const { color, position, normal } = g.attributes;
  const jointCount = { dog: 7, wolf: 7, chupacabra: 7, luchador: 6, volador: 6, elote: 1, sol: 1, nopal: 1, toro: 1, troca: 1 };
  if (!g.index || !position || !normal || color?.itemSize !== 4 || color.count !== position.count ||
      pivots?.length !== (jointCount[node.name] || 5) * 3 || !pivots.every(Number.isFinite))
    throw new Error('Incomplete canyon model ' + node.name);
  const joints = [];
  for (let i = 0; i < pivots.length; i += 3) joints.push(new T.Vector3().fromArray(pivots, i));

  // The exporter keeps the baked paint in COLOR_0. Decode alpha once, then
  // discard the source attribute. Far rigs skip small applied details using
  // a shorter draw range over the very same vertex and index buffers.
  const n = position.count, rgb = new Uint8Array(n * 3), dye = new Uint8Array(n);
  const bones = new Uint8Array(n * 4), weights = new Uint8Array(n * 4);
  const silhouette = [], details = [];
  const flags = i => Math.round(color.getW(i) * 255);
  for (let i = 0; i < n; i++) {
    const bits = flags(i);
    dye[i] = bits & 15;
    if (dye[i] > 5 && dye[i] !== 15) throw new Error('Unknown dye on ' + node.name);
    bones[i * 4] = (bits >> 4) & 7;
    if (bones[i * 4] >= joints.length) throw new Error('Missing joint on ' + node.name);
    weights[i * 4] = 255;
    rgb[i * 3] = Math.round(255 * color.getX(i));
    rgb[i * 3 + 1] = Math.round(255 * color.getY(i));
    rgb[i * 3 + 2] = Math.round(255 * color.getZ(i));
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3, true));
  if (joints.length > 1) {
    g.setAttribute('dye', new T.BufferAttribute(dye, 1));
    g.setAttribute('skinIndex', new T.BufferAttribute(bones, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4, true));
  }
  const index = g.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const list = flags(index[i]) & 128 ? details : silhouette;
    list.push(index[i], index[i + 1], index[i + 2]);
  }
  index.set(silhouette);
  index.set(details, silhouette.length);
  g.computeBoundingSphere();
  const far = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) far.setAttribute(name, attr);
  far.setIndex(g.index);
  far.setDrawRange(0, silhouette.length);
  far.boundingSphere = g.boundingSphere;
  return { near: g, far, joints };
}

export async function loadCast(load = url => new GLTFLoader().loadAsync(url)) {
  const { scene } = await load(new URL('./assets/canyon.glb', import.meta.url).href);
  const cast = Object.create(null);
  const materials = new Set();
  for (const node of scene.children) {
    materials.add(node.material);
    cast[node.name] = unpack(node);
  }
  for (const m of materials) m.dispose();
  return cast;
}

export function disposeCast(cast) {
  for (const { near, far } of Object.values(cast)) {
    near.dispose();
    far.dispose();
  }
}

function paintedMaterial(palette, ghost, eyes) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  if (ghost) {
    m.transparent = true;
    m.opacity = .86;
    m.emissive.setHex(0x334455);
  }
  const dyes = Array.from({ length: 6 }, (_, i) => new T.Color().fromArray(palette[i - 1] || [1, 1, 1]));
  m.onBeforeCompile = shader => {
    shader.uniforms.pigments = { value: dyes };
    shader.uniforms.eyesOpen = eyes;
    shader.vertexShader = `
      attribute float dye;
      uniform vec3 pigments[6];
      uniform float eyesOpen;
      varying vec3 eyeLight;
    ` + shader.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      eyeLight = vec3(0.);
      if (dye > 14.5) {
        eyeLight = vColor.rgb * eyesOpen;
        vColor.rgb *= .02;
      } else {
        vColor.rgb *= pigments[int(dye)];
      }
    `);
    shader.fragmentShader = 'varying vec3 eyeLight;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += eyeLight;'
    );
  };
  return m;
}

export function rig(shape, palette, kind) {
  const { near, far, joints } = shape;
  const eyes = { value: 1, get visible() { return !!this.value; }, set visible(v) { this.value = +v; } };
  const material = paintedMaterial(palette, kind === 'float', eyes);
  const mesh = new T.SkinnedMesh(near, material);
  // The gameplay poses lift hands with negative X, and spread the left
  // arm with positive Z. Turn those local axes around before binding so
  // they reach forward (-Z) and out, without mirroring the painted mesh.
  const upright = !['dog', 'quad', 'fly'].includes(kind);
  const bones = joints.map((pivot, i) => {
    const b = new T.Bone();
    b.position.copy(pivot);
    if (upright && i >= 1 && i <= 4) b.rotation.set(0, Math.PI, 0, 'YXZ');
    return b;
  });
  // La Doña can bend independently of the shoes. The player's entire
  // skeleton follows the body when seated/downed, including the mount.
  for (let i = 0; i < bones.length; i++) {
    const parent = i && !(kind === 'gordo' && i <= 2) ? bones[0] : mesh;
    parent.add(bones[i]);
  }
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = near.boundingSphere.clone();
  mesh.boundingSphere.radius += 1.1; // allow overhead poses without a CPU skinning pass
  const root = new T.Group();
  root.add(mesh);
  return {
    root, mesh, kind, body: bones[0], legs: bones.slice(1, 3), arms: bones.slice(3, 5),
    mats: [material], eyes: ['quad','float','fly','cucuy','nahual'].includes(kind) ? eyes : null,
    lod(distant) { mesh.geometry = distant ? far : near; },
  };
}
