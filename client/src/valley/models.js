// The Blender exports are libraries of shapes in bind space. Only the assembled,
// skinned figures ever reach the GPU. A missed download keeps that family's
// procedural rig playable for the whole visit.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Facets, disposeTree } from './facets.js';

async function library(load, url, names) {
  const { scene } = await load(url.href);
  try {
    const shapes = {};
    for (const name of names) {
      const geo = scene.getObjectByName(name)?.geometry;
      if (!geo?.index || !geo.attributes.normal || geo.attributes.color?.itemSize !== 4)
        throw new Error('Missing painted model ' + name);
      // Keep just the typed arrays, never the source scene, materials or textures.
      const { position, normal, color } = geo.attributes;
      shapes[name] = { position, normal, color, index: geo.index.array };
    }
    return shapes;
  } finally {
    disposeTree(scene);
  }
}

export async function loadModels(load = (url) => new GLTFLoader().loadAsync(url)) {
  const [miner, bugs] = await Promise.all([
    library(
      load,
      new URL('./assets/miner.glb', import.meta.url),
      Array.from({ length: 14 }, (_, i) => 'J' + i)
    ).catch(() => null),
    Promise.all([
      library(load, new URL('./assets/heads.glb', import.meta.url), ['Head', 'Predator', 'Eye', 'Pincer', 'Jaw']),
      library(load, new URL('./assets/shells.glb', import.meta.url), [
        'Thorax',
        'Carapace',
        'Abdomen',
        'Elytron',
        'Femur',
        'Tibia',
        'Barb',
        'Rostrum',
        'Striped',
        'Banded',
      ]),
      library(load, new URL('./assets/wings.glb', import.meta.url), ['Wing', 'Moth', 'Leaf', 'Fan', 'Fin']),
    ])
      .then((parts) => Object.assign({}, ...parts))
      .catch(() => null),
  ]);
  return { miner, bugs };
}

// Keep the existing animation state, bone poses and hit flashes on a late load.
export function refine(figure, detailed) {
  const { mesh } = figure;
  mesh.geometry.dispose();
  mesh.geometry = detailed.mesh.geometry;
  mesh.boundingSphere = mesh.boundingBox = null;
  detailed.mesh.material.dispose();
  detailed.mesh.skeleton.dispose();
  figure.height = detailed.height;
  figure.radius = detailed.radius;
  figure.span = detailed.span;
}

const z = new T.Vector3(0, 0, 1);
export class Anatomy extends Facets {
  parts = [];

  constructor(models) {
    super();
    this.models = models;
  }

  part(name, origin, size, palette, rotation = new T.Quaternion()) {
    const matrix = new T.Matrix4().compose(new T.Vector3(...origin), rotation, new T.Vector3(...size));
    this.parts.push({ shape: this.models[name], bone: this.index, matrix, dyes: palette.map((c) => new T.Color(c)) });
  }

  limb(name, base, end, width, palette) {
    const v = new T.Vector3(...end).sub(new T.Vector3(...base));
    this.part(name, base, [width, width, v.length()], palette, new T.Quaternion().setFromUnitVectors(z, v.normalize()));
  }

  wing(name, base, end, width, height, palette) {
    const v = new T.Vector3(...end).sub(new T.Vector3(...base)),
      s = Math.sign(v.x) || 1;
    this.part(
      name,
      base,
      [s * v.length(), height, width],
      palette,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(s, 0, 0), v.normalize())
    );
  }

  dress(jacket, skin) {
    for (const bone of this.bones) {
      this.bind(bone);
      this.part('J' + this.index, [0, 0, 0], [1, 1, 1], [jacket, skin]);
    }
  }

  geometry() {
    if (!this.parts.length) return super.geometry();
    // Keep the hand-built special features (antennae, clocks, evolution gear)
    // in the same draw. Don't unroll smooth, indexed shells into triangle soup.
    const first = this.points.length / 3;
    let count = first,
      length = first;
    for (const { shape } of this.parts) {
      count += shape.position.count;
      length += shape.index.length;
    }
    const result = new T.BufferGeometry();
    const triangles = count >= 65535 ? new Uint32Array(length) : new Uint16Array(length);
    result.setIndex(new T.BufferAttribute(triangles, 1));
    const attr = (name, size, Type = Float32Array) => {
      const a = new T.BufferAttribute(new Type(size * count), size);
      result.setAttribute(name, a);
      return a;
    };
    const position = attr('position', 3),
      normal = attr('normal', 3),
      color = attr('color', 3);
    const joints = attr('skinIndex', 4, Uint16Array),
      weights = attr('skinWeight', 4);
    if (first) {
      const extras = super.geometry();
      for (const key of Object.keys(result.attributes)) result.attributes[key].array.set(extras.attributes[key].array);
      for (let i = 0; i < first; i++) triangles[i] = i;
      extras.dispose();
    }
    const n = new T.Matrix3(),
      v = new T.Vector3(),
      tint = new T.Color();
    let offset = first,
      cursor = first;
    for (const { shape, bone, matrix, dyes } of this.parts) {
      const paint = shape.color,
        [dark, base, light] = dyes;
      n.getNormalMatrix(matrix);
      for (let i = 0; i < shape.position.count; i++) {
        const j = offset + i;
        v.fromBufferAttribute(shape.position, i).applyMatrix4(matrix);
        position.setXYZ(j, v.x, v.y, v.z);
        v.fromBufferAttribute(shape.normal, i).applyNormalMatrix(n);
        normal.setXYZ(j, v.x, v.y, v.z);
        joints.setX(j, bone);
        weights.setX(j, 1);
        const r = paint.getX(i),
          g = paint.getY(i),
          b = paint.getZ(i),
          a = paint.getW(i);
        tint.setRGB(r, g, b);
        // Alpha is an authoring mask. Miners dye canvas and skin independently.
        // Bugs store weights for three Barn pigments, except fixed details like eyes.
        if (!light) {
          if (a < 0.75) tint.multiply(a < 0.375 ? base : dark);
        } else if (a > 0.5) {
          tint.setRGB(
            dark.r * r + base.r * g + light.r * b,
            dark.g * r + base.g * g + light.g * b,
            dark.b * r + base.b * g + light.b * b
          );
        }
        color.setXYZ(j, tint.r, tint.g, tint.b);
      }
      const ix = shape.index,
        flip = matrix.determinant() < 0;
      for (let i = 0; i < ix.length; i += 3) {
        triangles[cursor++] = offset + ix[i];
        triangles[cursor++] = offset + ix[i + (flip ? 2 : 1)];
        triangles[cursor++] = offset + ix[i + (flip ? 1 : 2)];
      }
      offset += shape.position.count;
    }
    return result;
  }
}
