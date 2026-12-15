import * as T from 'three';

// Project soft contact into the soil, including where a cheap grass card
// crosses a slope. Rebuild on the same 5 m stride as the instances. Snap to
// the global 25 cm grid so the marks never swim as a patch streams in.
export function rootShadows(ground) {
  const size = 384;
  const bytes = new Uint8Array(size * size);
  const map = new T.DataTexture(bytes, size, size, T.RedFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  const origin = new T.Vector2();
  ground.addEventListener('dispose', () => map.dispose());
  function shadow(x, z, radius, darkness) {
    const u = (x - origin.x) * 4,
      v = (z - origin.y) * 4;
    const r = radius * 4;
    if (u < -r || v < -r || u > size + r || v > size + r) return;
    const right = Math.min(size - 1, u + r),
      bottom = Math.min(size - 1, v + r);
    for (let j = Math.max(0, Math.ceil(v - r)); j <= bottom; j++) {
      for (let i = Math.max(0, Math.ceil(u - r)); i <= right; i++) {
        const strength = 1 - ((u - i) ** 2 + (v - j) ** 2) / (r * r);
        if (strength <= 0) continue;
        const k = j * size + i;
        bytes[k] = Math.max(bytes[k], darkness * strength * strength);
      }
    }
  }
  return {
    begin(x, z) {
      bytes.fill(0);
      origin.set(Math.round(x) - 48, Math.round(z) - 48);
      map.needsUpdate = true;
    },
    stamp(mesh) {
      const { name, count, instanceMatrix } = mesh;
      if (name === 'vine' || name === 'dust' || name === 'lily' || name === 'coral') return;
      const blade = name === 'grass' || name === 'Gorge sedge';
      const shrub =
        blade ||
        ['fern', 'pebbles', 'agave', 'horsetail', 'flower', 'fungi', 'chips', 'Gorge horsetails'].includes(name);
      const footprint = blade ? 0.69 : shrub ? 1.01 : 1.95;
      const values = instanceMatrix.array;
      for (let i = 0; i < count * 16; i += 16) {
        shadow(values[i + 12], values[i + 14], footprint * values[i + 5], blade ? 157 : shrub ? 176 : 204);
      }
    },
    uniforms: { rootMap: { value: map }, rootOrigin: { value: origin } },
  };
}

// Backlit foliage transmits warm sunlight. Near the ground plants are darker,
// toward the tips their thin waxy surface catches a narrow reflected highlight.
// Reuse the sky's seamless noise for woody fibres and uneven leaf surfaces.
export function leafSurface(shader, sky) {
  Object.assign(shader.uniforms, {
    leafNoise: sky.cloudMap,
    leafSun: sky.sun,
    leafCover: sky.cover,
    leafDay: sky.daylight,
    leafQuality: sky.quality,
  });
  shader.vertexShader =
    'varying vec4 leaf;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #ifdef USE_INSTANCING
      leaf = vec4((instanceMatrix * vec4(transformed,1.)).xyz,position.y);
    #else
      leaf = vec4(transformed,position.y);
    #endif
    #include <project_vertex>
  `
    );
  shader.fragmentShader =
    `
    uniform vec3 leafSun;
    uniform float leafCover, leafDay, leafQuality;
    uniform sampler2D leafNoise;
    varying vec4 leaf;
  ` +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    float root = smoothstep(-.08,.61,leaf.w);
    outgoingLight *= mix(vec3(.36,.44,.38), vec3(.87,.93,.86), root);
    float closeLeaf = 1.-smoothstep(14.,46.,length(vViewPosition));
    if (closeLeaf > 0. && leafQuality > .5) {
      vec2 p = vec2(leaf.x+.58*leaf.z,leaf.y-.32*leaf.z);
      vec4 flecks = texture2D(leafNoise,p*vec2(.43,.14));
      float green = smoothstep(.0,.07,diffuseColor.g-diffuseColor.r*.73);
      float bark = 1.-smoothstep(.0,.023,diffuseColor.g-diffuseColor.r*.69);
      if (bark > 0.) {
        // Vertical furrows, islands of lichen and a moss skirt that breaks
        // up at a different height on each face of the trunk.
        vec2 barkUV = p * vec2(.44,.064);
        vec4 rind = texture2D(leafNoise,barkUV + .039*flecks.ar);
        float cut = 1.-smoothstep(.011,.059,abs(rind.g+.21*rind.a-.47));
        float moss = smoothstep(.44,.72,flecks.a + .48*(rind.r-.5) + .23*(flecks.g-.5));
        moss *= 1.-smoothstep(.76,4.6,leaf.w + 2.1*(rind.a-.5));
        vec3 stain = vec3(.44,1.74,.66) * (1.+.86*(flecks.g-.5));
        vec3 wood = vec3(.51+.89*rind.a-.4*cut);
        outgoingLight *= mix(vec3(1.),mix(wood,stain,moss),bark*closeLeaf);
      }
      outgoingLight *= 1. + closeLeaf * (.56*(flecks.g-.5) + .73*(flecks.a-.5));
      vec3 L = mat3(viewMatrix) * leafSun;
      vec3 V = normalize(vViewPosition);
      float translucent = pow(max(.0, dot(-L,V)),3.) * (.44+.56*abs(dot(normal,L)));
      float wax = pow(max(.0,dot(normal,normalize(L+V))),22.);
      vec3 transmitted = diffuseColor.rgb * vec3(1.7,1.23,.55) * translucent;
      outgoingLight += green * root * closeLeaf * (1.-.78*leafCover) *
        (transmitted + vec3(.087,.093,.107)*wax) * (.072 + .928*leafDay);
    }
    #include <opaque_fragment>
  `
    );
}

// Grain follows each plank in object space, even on a turned piece of furniture.
export function stationFinish(station, leaves, scene) {
  const sky = scene.getObjectByName('Valley sky')?.material.uniforms;
  if (!sky) return;
  leaves.material.customProgramCacheKey = () => 'station-leaves';
  leaves.material.onBeforeCompile = (shader) => leafSurface(shader, sky);
  const material = station.material;
  material.customProgramCacheKey = () => 'station-timber';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.patina = sky.cloudMap;
    shader.uniforms.daylight = sky.daylight;
    shader.vertexShader =
      'varying vec3 plank;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      plank = position;
    `
      );
    shader.fragmentShader =
      'uniform sampler2D patina; uniform float daylight; varying vec3 plank;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float lamp = step(3.42,plank.y) * step(plank.y,4.07) * step(.75,diffuseColor.g) * step(.88,diffuseColor.r);
      float wood = smoothstep(.01,.095,diffuseColor.r-diffuseColor.b);
      vec2 p = vec2(plank.x+.41*plank.z,plank.y-.79*plank.z);
      vec4 pits = texture2D(patina,p*.211);
      vec4 grain = texture2D(patina,p*mix(vec2(.58),vec2(.075,.88),wood)+pits.a*.022);
      float stain = .51*(pits.a-.5) + .41*(grain.g-.5) + .68*(grain.r-.5);
      outgoingLight *= 1. + stain * (1.-smoothstep(16.,51.,length(vViewPosition)));
      outgoingLight *= mix(.63,1.,smoothstep(-.06,.36,plank.y));
      outgoingLight += vec3(3.8,1.4,.32) * lamp * (1.-daylight);
      #include <opaque_fragment>
    `
      );
  };
}
