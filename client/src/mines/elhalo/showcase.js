// The northwest truck road. The buttresses sit behind the collision walls.
// Their facing profiles share bedding planes but fracture independently.
import * as T from 'three';
import { CANYON_WALLS, TRUCK_PATH, terrain, rng } from '../../../../server/elhalo/map.js';
import { fbm2 } from './textures.js';
import { carveEastWorks } from './scenery.js';

function batch() {
  const pos = [], colors = [], uv = [], indices = [];
  return {
    vertex(x, y, z, r, g, b, u = 0, v = 0) {
      pos.push(x, y, z);
      colors.push(r, g, b);
      uv.push(u, v);
      return pos.length / 3 - 1;
    },
    indices,
    finish(carve=false) {
      if(carve) carveEastWorks(pos,indices,true);
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

export function eastBluffs(ultra=false) {
  const mesh = batch(), random = rng(58127), caps = [];
  // Wall, centre along wall, half-width, setback, summit. Offset the
  // second row to break the skyline without affecting the tunnel mouth.
  const stacks = [
    [11, 5, 5, 5, 22], [11, 13, 6, 6, 23], [12, 4, 7, 7, 21],
    [12, 12, 5, 4, 19], [13, 6, 7, 5, 21],
    [11, 3, 3, 0, 17], [11, 8, 3.8, 0, 13], [11, 14, 5, 0, 16],
    [12, 3, 4, 0, 20], [12, 9, 4, 0, 12], [12, 14, 3.6, 0, 15],
    [13, 5, 5, 0, 13],
    // Back the long west bend and south switchback with staggered crowns.
    [33, 6, 5, 2, 27], [34, 4, 5, 0, 34], [34, 12, 4, 0, 25],
    [18, 5, 4, 1, 22], [19, 6, 5, 2, 27],
  ];
  for (const [wall, mid, radius, offset, height] of stacks) {
    const w = CANYON_WALLS[wall], phase = random() * 10;
    const N = ultra ? 72 : wall >= 18 ? 16 : 25, shade = .72 + random() * .25;
    let prev;
    function row(h, lip, light, cap = false) {
      let first;
      const t = h / height, start = mid + phase;
      for (let i = 0; i <= N; i++) {
        const angle = (i % N) / N * Math.PI * 2;
        const edge = v => Math.sign(v) * Math.pow(Math.abs(v), .67);
        const a = edge(Math.cos(angle)), b = edge(Math.sin(angle));
        const crack = cap ? 0 : fbm2(a * 3 + phase + h * .08, b * 3 + h * .25) - .5;
        const ribs = ultra ? .21*Math.sin(13*angle+t+phase)+.11*Math.cos(29*angle+phase+h*.16) : 0;
        const fracture = cap ? 0 : Math.sin(angle * 5 + phase + t) * .25 + crack * 1.35+ribs;
        const width = cap ? 0 : radius * (1 - .19 * t - (.24 + .14 * Math.sin(phase)) * t ** 7) + lip + fracture;
        const along = mid + a * width + t * 2.3 * Math.sin(phase);
        const depth = offset + Math.max(.03, radius * .94 + b * width * .86 + .65 * crack + t * Math.cos(phase));
        const x = w.ax + w.tx * along + w.nx * depth;
        const z = w.az + w.tz * along + w.nz * depth;
        const y = h + .09 * (x - 35) + .39 * Math.sin(z * .51 + h * .14) + (cap ? 0 : .54 * crack)
          + t ** 4 * (a * Math.sin(phase) * 2.1 + b * 1.3) * (cap ? 0 : 1);
        const k = shade * light * (.84 + .76 * crack) * (.72 + .28 * Math.min(1, Math.max(h, 0) * .28));
        const q = mesh.vertex(x, y, z, k, k * .51, k * .3, start + i / N * Math.round(radius * .7), h / 7 + .085 * crack);
        caps[q]=h-height*.82;
        if (i && prev !== undefined) {
          const p = prev + i;
          mesh.indices.push(p - 1, p, q);
          if (!cap) mesh.indices.push(p - 1, q, q - 1);
        }
        if (!i) first = q;
      }
      prev = first;
    }
    row(-2, 0, .5);
    for (let h = 1; h < height - 1; h += 1.25 + random() ** 2 * 4.5) {
      const lip = random() * .89 - .4, split = random() ** 2;
      row(h, lip, 1.09);
      row(h + .13, lip - .14 - split * .62, .83 - .45 * split);
      row(h + .23, lip - .17 - split * .64, .68 - .39 * split);
      row(h + .33 + .49 * split, lip + .2, .98);
      row(h + .75 + .38 * split, lip + .08, 1.16);
    }
    row(height, -.18, 1);
    row(height + 1.3, 0, .94, true);
  }
  // Fallen blocks, sunk into the foot of the two walls. Keep anything
  // tall enough to suggest cover outside the play space.
  for (const w of CANYON_WALLS.slice(11, 13)) {
    for (let i = 0; i < 165; i++) {
      const along = random() * w.len, d = random() ** 2 * 2.9;
      const x = w.ax + along * w.tx - d * w.nx, z = w.az + along * w.tz - d * w.nz;
      if (x>41 && Math.abs(z+48)<3.5) continue;
      const y = terrain(x, z), r = .07 + random() ** 3 * (.65 - .17 * d);
      const k = .4 + random() * .51;
      const p = mesh.vertex(x, y + r * .62, z, k, k*.64, k*.47, x/3, z/3);
      for (let j = 0; j < 7; j++) {
        const a = j * Math.PI * 2 / 7, dx = r * Math.cos(a), dz = r * Math.sin(a);
        const size = .35 + random() * .52;
        mesh.vertex(x+dx*size, y+r*random()*.59, z+dz*size, k, k*.57, k*.32, (x+dx)/3, (z+dz)/3);
        mesh.vertex(x+dx, y-r*.43, z+dz, .22, .12, .07, (x+dx)/3, (z+dz-r)/3);
        const u = p + 1 + 2*j, v = p + 1 + 2*((j+1)%7);
        mesh.indices.push(p,v,u, u,v,v+1, u,v+1,u+1);
      }
    }
  }
  const geo=mesh.finish(true);
  // The remaining vertices belong to the loose rubble at the foot of the wall.
  const line=new Float32Array(geo.attributes.position.count).fill(-10);
  line.set(caps);
  geo.setAttribute('snowCap',new T.BufferAttribute(line,1));
  return geo;
}

// Low tufts and broken stone along the two verges. All blades share a
// single opaque batch, with dark roots and sun-bleached tips.
export function roadShoulders(contact, grass = [], trackDistance=()=>Infinity) {
  const mesh = batch(), random = rng(2289);
  function tuft(x,z,h,dry,count) {
    contact(x, z, count===27 ? .5 : .32);
    for (let j = 0; j < count; j++) {
      const a = random() * 6.28, s = Math.sin(a), c = Math.cos(a);
      const r = random() * .28, px = x + r * c, pz = z + r * s;
      const y = terrain(px, pz) - .04, tip = h * (.5 + random() * .7);
      const k = .55 + random() * .45;
      const w = .008 + random() * .01;
      const p = mesh.vertex(px - s * w, y, pz + c * w, .031, .02, .004);
      mesh.vertex(px + s * w, y, pz - c * w, .09, .073, .015);
      for (const dir of [-1, 1]) {
        mesh.vertex(px + c * r * .24 + dir * s * w * .6, y + tip * .64, pz + s * r * .24 - dir * c * w * .6,
          (.14 + dry * .28) * k, .28 * k, .044 * k, tip*.62);
      }
      mesh.vertex(px + c * r, y + tip, pz + s * r, (.32 + dry * .46) * k, .49 * k, .14 * k, tip);
      mesh.indices.push(p, p+1, p+2, p+1, p+3, p+2, p+2, p+3, p+4);
    }
  }
  const [ax, az] = TRUCK_PATH[1], [bx, bz] = TRUCK_PATH[2];
  const length = Math.hypot(bx - ax, bz - az);
  for (let i = 0; i < 440; i++) {
    const t = random(), side = (random() > .5 ? 1 : -1) * (2.2 + random() ** 2 * 5);
    const x = ax + t * (bx - ax) + side * (bz - az) / length;
    const z = az + t * (bz - az) - side * (bx - ax) / length;
    if(trackDistance(x,z)<1.45) continue;
    const density = fbm2(x * .38, z * .38);
    if (density > .535) {
      const h = .08 + random() ** 2 * .39, dry = random();
      tuft(x,z,h,dry,27);
    } else {
      const r = .033 + random() ** 3 * .123, y = terrain(x, z);
      contact(x, z, r * 1.7);
      const p = mesh.vertex(x + .2 * r, y + r * .52, z, .52, .23, .1);
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3, d = r * (.7 + random() * .55);
        mesh.vertex(x + Math.cos(a) * d, y - .055, z + Math.sin(a) * d, .13, .06, .028);
        mesh.indices.push(p, p + 1 + (j + 1) % 6, p + 1 + j);
      }
    }
  }
  for(const [x,z] of grass) if(trackDistance(x,z)>=1.45) tuft(x,z,.14+random()*.23,random()*.7,13);
  return mesh.finish();
}

// Pack the scan's tangent X/Y and diffuse luminance into a single fetch.
// Keep the procedural materials available until each download succeeds.
function scan(material, url, ready) {
  if (typeof Image === 'undefined') return; // Geometry-only builds have no image decoder.
  let disposed = false;
  const tex = new T.TextureLoader().load(url, image => {
    if (disposed) return;
    image.wrapS = image.wrapT = T.RepeatWrapping;
    image.anisotropy = 2;
    if (ready(image) === false) return;
    material.needsUpdate = true;
  });
  material.addEventListener('dispose', () => { disposed = true; tex.dispose(); });
}

// Wide vertical joints divide the rim into buttresses. Finer horizontal
// grooves follow one continuous bedding plane across neighbouring columns.
export function sandstoneCut(x,z,h,height) {
  const fade = Math.min(1,(h-.45)*.65,(height-h)*.65);
  if (!(fade>0)) return 0;
  const joint = Math.abs(fbm2(x*.146,z*.146)-.51);
  const level = h*.46+.57*fbm2(x*.065+4,z*.065);
  const seam = level-Math.floor(level);
  const slot = Math.max(0,1-joint*10);
  const bed = Math.max(0,1-Math.abs(seam-.33)*2.8);
  return fade*fade*(3-2*fade)*(1.21*slot*slot+.58*bed*bed+.095*seam);
}

export function sediment(material) {
  scan(material, new URL('./assets/marble_cliff_03.jpg', import.meta.url).href, image => {
    material.bumpMap = null;
    material.normalMap = image;
  });
  material.onBeforeCompile = shader => {
    if (!material.normalMap) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 strataPos = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
        float bedding = strataPos.y+.13*sin(strataPos.x*.52+strataPos.z*.22)
                         +.29*sin(strataPos.z*.17-strataPos.x*.25);
        vec2 bed = vNormalMapUv + vec2(0.,(bedding-strataPos.y)*.086);
        vec3 cut = texture2D(normalMap, bed).rgb;
        vec3 chips = texture2D(normalMap, bed * vec2(3.7, 5.1)).rgb;
        float grain = texture2D(map, vMapUv * vec2(.8, 2.1)).r;
        float layer = fract(bedding*1.36+.21*grain+.085*cut.b);
        float seam = (1.-smoothstep(.009,.09,abs(layer-.39)))*(1.-smoothstep(.04,.33,fwidth(bedding)));
        float oxide = smoothstep(.32,.78,grain+.18*sin(bedding*2.2));
        diffuseColor.rgb *= mix(vec3(.94,.98,1.07),vec3(1.08,.92,.79),oxide)*(1.-.26*seam);
        diffuseColor.rgb *= vec3(.68,.56,.49) * (.025 + 1.8 * cut.b) *
          (.32 + 1.27 * chips.b) * (.66 + .44 * grain);`)
      .replace('#include <normal_fragment_maps>', `
        vec2 slope = (cut.rg - .5) * 1.69 + (chips.rg - .5) * 1.14;
        normal = normalize(tbn * vec3(slope, 1.));`)
      .replace('#include <opaque_fragment>', `
        vec3 cliff = cameraPosition - (vec4(vViewPosition,0.) * viewMatrix).xyz;
        float dust = smoothstep(6.,38.,length(vViewPosition)) * (1.-smoothstep(1.,5.,cliff.y));
        dust *= smoothstep(9.,24.,cliff.x) * (1.-smoothstep(-45.,-31.,cliff.z));
        outgoingLight = mix(outgoingLight, vec3(.92,.49,.27), dust * .27 * (1.-moonK));
        #include <opaque_fragment>`);

  };
}

export function trail(material) {
  // Bake root and pebble contact into a single-channel patch covering the
  // canyon. No extra shadow caster or transparent decal per tuft.
  const size = 1024, data = new Uint8Array(size * size);
  const ao = new T.DataTexture(data, size, size, T.RedFormat);
  ao.magFilter = ao.minFilter = T.LinearFilter;
  ao.needsUpdate = true;
  material.addEventListener('dispose', () => ao.dispose());
  function contact(x, z, r) {
    const cx = (x+80)*size/160, cy = (z+80)*size/160, radius = r*size/160;
    for (let j = Math.max(1, Math.floor(cy-radius)); j <= Math.min(size-2, cy+radius); j++) {
      for (let i = Math.max(1, Math.floor(cx-radius)); i <= Math.min(size-2, cx+radius); i++) {
        const k = 1 - ((i-cx)**2 + (j-cy)**2) / (radius*radius);
        if (k > 0) data[j*size+i] = Math.max(data[j*size+i], 185*k*k);
      }
    }
  }
  const prior = material.onBeforeCompile;
  let gravel, sand;
  function loaded() {
    if (!sand || !gravel) return false;
    material.defines = { ...material.defines, TRAIL_SURFACE: 1 };
  }
  scan(material, new URL('./assets/terrain_red_01.jpg', import.meta.url).href, t => { gravel = t; return loaded(); });
  scan(material, new URL('./assets/sand_01.jpg', import.meta.url).href, t => { sand = t; return loaded(); });
  material.onBeforeCompile = (shader, renderer) => {
    prior(shader, renderer);
    if (!sand || !gravel) return;
    shader.uniforms.contactMap = { value: ao };
    shader.uniforms.dune = { value: sand };
    shader.uniforms.shale = { value: gravel };
    shader.fragmentShader = 'uniform sampler2D dune, shale, contactMap;\n' + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float amount = smoothstep(2.,12.,gu.x) * (1.-smoothstep(-41.,-28.,gu.y));
        vec3 duneDetail = texture2D(dune,gu*.31).rgb;
        diffuseColor.rgb *= mix(.69+.61*duneDetail.b,1.,amount);
        normal=normalize(normal-mat3(viewMatrix)*vec3(duneDetail.r-.5,0.,duneDetail.g-.5)*.36*(1.-amount));
        if (amount > 0.) {
          vec3 grit = texture2D(shale, gu * .39).rgb;
          vec3 dust = texture2D(dune, gu * .19).rgb;
          float patchiness = texture2D(dune, gu * .047).b;
          float stones = smoothstep(.43,.69,patchiness + (grit.b-.5)*.31) * (1.-.95*onRoad);
          float verge = 1.-smoothstep(1.4,2.4,rd + .77*(grit.b-.5) + dust.b-.55);
          float wear = (1.-smoothstep(.08,.32,abs(rd-.74)+.11*(dust.b-.5)));
          float tint = (.19 + dust.b*1.43) * (.47 + .89 * patchiness);
          vec3 clay = mix(vec3(.36,.146,.073),vec3(.65,.29,.139),verge);
          vec3 soil = clay * tint * mix(1.,.34+grit.b*1.26,stones) * (1.-wear*.21);
          diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * soil, amount);
          vec2 slope = mix((dust.rg-.5)*.49,(grit.rg-.5)*1.13,stones);
          normal = normalize(normal - mat3(viewMatrix) * vec3(slope.x,0.,slope.y) * amount);
        }
        // Dampen the waterline. Break up the transition with the same
        // dunes that perturb the ground normal, including after a flood.
        float bank = smoothstep(.22,.84,vSplat.y+.39*(duneDetail.b-.5));
        diffuseColor.rgb *= mix(vec3(1.),vec3(.54,.61,.69),bank*(1.-smoothstep(.04,.37,vWet.x)));
        diffuseColor.rgb *= 1. - texture2D(contactMap, gu/160.+.5).r;`);
  };
  return contact;
}

export function daylight(sky) {
  const m = sky.skyMesh.material;
  scan(m, new URL('./assets/kloofendal.jpg', import.meta.url).href, image => {
    image.colorSpace = T.SRGBColorSpace;
    image.wrapT = T.ClampToEdgeWrapping;
    image.repeat.x = -1;
    image.offset.x = .65;
    m.map = image;
    m.vertexColors = false;
    sky.clouds.visible = false;
    for (const child of sky.sun.children) child.visible = false;
  });
}
