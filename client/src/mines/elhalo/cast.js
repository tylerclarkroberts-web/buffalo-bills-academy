// One indexed Blender mesh per character, shared across the wave. Only the
// bones, dye uniforms and hit flashes belong to the individual actor.
import * as T from 'three';
import { fieldSuit } from './fieldSuit.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function unpack(node) {
  const { geometry: g, userData: { pivots, hinges = [] } } = node;
  const { color, position, normal } = g.attributes;
  const jointCount = { dog: 7, wolf: 7, chupacabra: 7, luchador: 6, volador: 6, elote: 1, sol: 1, nopal: 1, toro: 1, troca: 1 };
  if (!g.index || !position || !normal || color?.itemSize !== 4 || color.count !== position.count ||
      pivots?.length !== (jointCount[node.name] || 5) * 3 || !pivots.every(Number.isFinite))
    throw new Error('Incomplete canyon model ' + node.name);
  const joints = [];
  for (let i = 0; i < pivots.length; i += 3) joints.push(new T.Vector3().fromArray(pivots, i));

  // Secondary pivots follow the original arm/leg IDs in the packed file.
  // Store these in parent space, including the half-turn at the hip/shoulder.
  const base = joints.length, children = [];
  if (hinges.length % 4 || !hinges.every(Number.isFinite)) throw new Error('Bad limb pivots');
  for (let i=0; i<hinges.length; i+=4) {
    const parent=hinges[i];
    if (![1,2,3,4].includes(parent) || children[parent]) throw new Error('Bad limb parent');
    const local=new T.Vector3().fromArray(hinges,i+1).sub(joints[parent]);
    local.x*=-1; local.z*=-1;
    children[parent]=joints.length;
    joints.push(local);
  }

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
    const primary=(bits >> 4) & 7;
    if (primary >= base) throw new Error('Missing joint on ' + node.name);
    if (dye[i] >= 8 && dye[i] !== 15) {
      if (!children[primary]) throw new Error('Missing hinge on ' + node.name);
      bones[i*4]=children[primary];
      dye[i]-=8;
    } else bones[i*4]=primary;
    if (dye[i] > 5 && dye[i] !== 15) throw new Error('Unknown dye on ' + node.name);
    weights[i * 4] = 255;
    rgb[i * 3] = Math.round(255 * color.getX(i));
    rgb[i * 3 + 1] = Math.round(255 * color.getY(i));
    rgb[i * 3 + 2] = Math.round(255 * color.getZ(i));
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3, true));
  if (node.name === 'toro') g.setAttribute('wheel',new T.BufferAttribute(dye,1));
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
  return { near: g, far, joints, children };
}

const loadGLB = url => new GLTFLoader().loadAsync(url);

export function loadCast(load = loadGLB, ultra = false, art = null) {
  return loadLibrary(load(new URL('./assets/canyon.glb', import.meta.url).href), ultra, art);
}

export function loadWinterCast(load = loadGLB) {
  return loadLibrary(load(new URL('./assets/winter.glb', import.meta.url).href));
}

async function loadLibrary(file, ultra, art) {
  const { scene } = await file;
  const sculpts = await art;
  const cast = Object.create(null);
  const materials = new Set();
  for (const node of scene.children) {
    materials.add(node.material);
    const shape = unpack(node);
    if (node.name === 'player') {
      // Retain the exported bind pose and pivots, replacing only the skin.
      cast.player = fieldSuit(shape,ultra,sculpts);
      shape.near.dispose();
      shape.far.dispose();
    } else cast[node.name] = shape;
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
  const { near, far, joints, children } = shape;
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
  // A waist pivot keeps the boots planted during a turn or a flinch.
  const spine=children.length ? new T.Bone() : null;
  if (spine) {
    spine.position.y=kind==='gordo' ? .74 : joints[1].y;
    mesh.add(spine);
    bones[0].position.y-=spine.position.y;
  }
  for (let i=0; i<bones.length; i++) {
    const upper=children.indexOf(i);
    if (upper>0) bones[upper].add(bones[i]);
    else if (!i) (spine || mesh).add(bones[i]);
    else if (spine && i<=2) mesh.add(bones[i]);
    else bones[0].add(bones[i]);
  }
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = near.boundingSphere.clone();
  mesh.boundingSphere.radius += 1.1; // allow overhead poses without a CPU skinning pass
  const root = new T.Group();
  root.add(mesh);
  return {
    spine, knees: [bones[children[1]],bones[children[2]]], elbows: [bones[children[3]],bones[children[4]]],
    root, mesh, kind, body: bones[0], legs: bones.slice(1, 3), arms: bones.slice(3, 5),
    mats: [material], eyes: ['quad','float','fly','cucuy','nahual'].includes(kind) ? eyes : null,
    lod(distant) { mesh.geometry = distant ? far : near; },
  };
}
