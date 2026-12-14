// Coloured facets packed into one draw per figure, or instanced for the valley's foliage.
// As in Briar Isle, a part can be bound to a joint before its facets are added.
import * as T from 'three';

const V = T.Vector3;
const up = new V(0, 1, 0), right = new V(1, 0, 0);
const { sin, cos, PI } = Math;

export function randomStream(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}

export class Facets {
  points = [];
  colors = [];
  indices = [];
  shells = [];
  bones = [];
  palette = new Map();
  index = 0;

  joint(x, y, z, parent = null) {
    const b = new T.Bone();
    b.position.set(x, y, z);
    if (parent) {
      b.position.sub(parent.userData.pivot);
      parent.add(b);
    }
    b.userData.pivot = new V(x, y, z);
    this.index = b.userData.index = this.bones.push(b) - 1;
    return b;
  }

  bind(bone) { this.index = bone.userData.index; }

  tri(a, b, c, color, light = 1) {
    let tint = this.palette.get(color);
    if (!tint) {
      tint = new T.Color(color);
      this.palette.set(color, tint);
    }
    for (const p of [a, b, c]) {
      this.points.push(p.x, p.y, p.z);
      this.colors.push(tint.r * light, tint.g * light, tint.b * light);
      if (this.bones.length) this.indices.push(this.index, 0, 0, 0);
    }
  }

  // Radii (not diameters). Facet brightness deepens toward the underside.
  oval(x, y, z, rx, ry, rz, color, sides = 8, rows = 5, tilt = 0) {
    const start = this.points.length / 3;
    const top = new V(x, y + ry, z);
    let ring;
    for (let i = 1; i <= rows; i++) {
      const lat = PI * i / rows, w = sin(lat), cy = cos(lat), next = [];
      for (let j = 0; j < sides; j++) {
        const a = PI * 2 * j / sides;
        next.push(new V(x + rx * w * sin(a), y + ry * cy + tilt * w * cos(a), z + rz * w * cos(a)));
      }
      const shade = 1 + cy * 0.28;
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        if (i < rows) this.tri(i === 1 ? top : ring[j], next[j], next[k], color, shade);
        if (ring) this.tri(ring[j], next[k], ring[k], color, shade);
      }
      ring = next;
    }
    if (this.bones.length && rx && ry && rz) {
      this.shells.push({ start, end: this.points.length / 3, x, y, z, rx, ry, rz, tilt });
    }
  }

  rod(a, b, r, end, color, sides = 5) {
    const p = new V(...a), q = new V(...b), dir = q.clone().sub(p).normalize();
    const u = new V().crossVectors(dir, Math.abs(dir.y) > 0.95 ? right : up).normalize();
    const v = new V().crossVectors(dir, u);
    let lastP, lastQ;
    for (let i = 0; i <= sides; i++) {
      const t = i * PI * 2 / sides;
      const unit = u.clone().multiplyScalar(cos(t)).addScaledVector(v, sin(t));
      const x = p.clone().addScaledVector(unit, r), y = q.clone().addScaledVector(unit, end);
      if (i) {
        if (r) this.tri(lastP, x, lastQ, color);
        if (end) this.tri(x, y, lastQ, color);
        if (r) this.tri(p, x, lastP, color, 0.85);
        if (end) this.tri(q, lastQ, y, color);
      }
      lastP = x;
      lastQ = y;
    }
  }

  box(x, y, z, w, h, d, color, roll = 0) {
    const p = [];
    for (const k of [-d / 2, d / 2]) for (const j of [-h / 2, h / 2]) for (const i of [-w / 2, w / 2]) {
      p.push(new V(x + i * cos(roll) - j * sin(roll), y + j * cos(roll) + i * sin(roll), z + k));
    }
    for (const [a, b, c, e] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [5, 1, 3, 7], [4, 6, 2, 0]]) {
      this.tri(p[a], p[b], p[c], color);
      this.tri(p[a], p[c], p[e], color);
    }
  }

  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    if (this.bones.length) {
      const weights = new Float32Array(this.indices.length);
      for (let i = 0; i < weights.length; i += 4) weights[i] = 1;
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.indices, 4));
      g.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
    }
    g.computeVertexNormals();
    // Soften curved shells in bind space. Never weld across a joint or
    // smooth the hard edge where a wing case meets the body.
    if (this.shells.length) {
      const { position, normal } = g.attributes;
      const rounded = new V(), facet = new V();
      for (const { start, end, x, y, z, rx, ry, rz, tilt } of this.shells) {
        for (let i = start; i < end; i++) {
          const u = position.getX(i) - x, v = position.getZ(i) - z;
          const vertical = (position.getY(i) - y - tilt * v / rz) / (ry * ry);
          rounded.set(u / (rx * rx), vertical, v / (rz * rz) - vertical * tilt / rz).normalize();
          facet.fromBufferAttribute(normal, i).lerp(rounded, .87).normalize();
          normal.setXYZ(i, facet.x, facet.y, facet.z);
        }
      }
    }
    return g;
  }

  rig() {
    const mat = new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 27, specular: 0x34302b });
    // A soft sky reflection keeps the silhouette legible in backlight.
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float edgeLight = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.), 3.);
        outgoingLight += edgeLight * (vec3(.047,.082,.101) + .26 * diffuseColor.rgb);
        #include <opaque_fragment>
      `);
    };
    const mesh = new T.SkinnedMesh(this.geometry(), mat);
    mesh.add(this.bones[0]);
    mesh.bind(new T.Skeleton(this.bones));
    mesh.frustumCulled = false;
    return mesh;
  }
}

export function disposeTree(root) {
  const seen = new Set();
  root.traverse((node) => {
    for (const part of [node.geometry, node.material?.map, node.material, node.skeleton]) {
      if (part && !seen.has(part)) {
        part.dispose();
        seen.add(part);
      }
    }
    if (node.isInstancedMesh) node.dispose();
  });
  root.removeFromParent();
}
