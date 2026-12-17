import * as T from 'three';
import { MAP, terrain } from '../../../../server/elhalo/map.js';
import { fbm2 } from './textures.js';

const hardSurfaces = MAP.boxes.filter(b => ['grate','case','rail','ridge_face','cave_rock','barricade'].includes(b.k));
export function hardImpact({x,y,z}) {
  return hardSurfaces.some(b => x>=b.x0-.07 && x<=b.x1+.07 && y>=b.y0-.07 && y<=b.y1+.07 &&
    z>=b.z0-.07 && z<=b.z1+.07);
}

// A limited history on the rendered terrain itself. Multiplying the ground
// colour keeps prints under shadows, shoreline foam and rising flood water.
export function battlefield(ground) {
  const size = 1024, pixels = new Uint8Array(size * size);
  const map = new T.DataTexture(pixels, size, size, T.RedFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  ground.addEventListener('dispose', () => map.dispose());
  const prior = ground.onBeforeCompile;
  ground.onBeforeCompile = (s, r) => {
    prior.call(ground, s, r);
    s.uniforms.traces = { value: map };
    s.fragmentShader = 'uniform sampler2D traces;\n' + s.fragmentShader.replace('#include <lights_lambert_fragment>', `
      float soot = texture2D(traces, (gu + vec2(64., 80.)) / vec2(128.,160.)).r;
      diffuseColor.rgb *= 1. - soot * vec3(.9,.95,.98);
      #include <lights_lambert_fragment>`);
  };
  let dirty = false, last = 0, foot = 1;
  function stain(x, z, radius, yaw, boot) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const u = (x + 64) * 8, v = (z + 80) * 6.4;
    const r = Math.ceil(radius * 8);
    for (let j = Math.max(1, Math.floor(v)-r); j <= Math.min(size-2, v+r); j++) {
      for (let i = Math.max(1, Math.floor(u)-r); i <= Math.min(size-2, u+r); i++) {
        const dx = (i+.5-u)/8, dz = (j+.5-v)/6.4;
        const a = (dx*c-dz*s)/radius, b = (dx*s+dz*c)/radius;
        const d = Math.hypot(a * (boot ? 2 : 1), b);
        if (d > 1) continue;
        const k = boot ? 98*(1-d*d) : (1-d)*290*(.24 + fbm2(dx*4+x,dz*4+z,3));
        const index = j*size+i;
        pixels[index] = Math.min(222, Math.max(pixels[index], k));
      }
    }
    dirty = true;
  }
  return {
    step(x, y, z, yaw) {
      if (Math.abs(y-terrain(x,z)) > .16) return;
      foot *= -1;
      stain(x + Math.cos(yaw)*foot*.15, z - Math.sin(yaw)*foot*.15, .24, yaw, true);
    },
    burn(x, z, size) { stain(x, z, size, 0, false); },
    tick(t) {
      if (dirty && t-last > .24) { map.needsUpdate = true; last = t; dirty = false; }
    },
    clear() { pixels.fill(0); dirty = true; },
  };
}

// Each round has a white-hot leading edge and a narrowing, fading tail.
// A single mesh replaces the old box, with no added transparent passes.
export function tracerBody() {
  const geometry = new T.CylinderGeometry(.018,.002,1,5,1,false).rotateX(Math.PI/2);
  const p = geometry.attributes.position, colors = [];
  for (let i=0;i<p.count;i++) {
    const hot = p.getZ(i) > 0;
    colors.push(hot ? 3 : .32, hot ? 3 : .18, hot ? 4 : .08, hot ? 1 : .05);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors,4));
  return new T.Mesh(geometry, new T.MeshBasicMaterial({
    transparent:true, depthWrite:false, vertexColors:true, blending:T.AdditiveBlending,
  }));
}

// Surface detail in bind space stays attached during skeletal and suspension
// animation. Use the existing draw and material so palette and camo still work.
export function finishSurface(material, kind) {
  const prior = material.onBeforeCompile, key = material.customProgramCacheKey();
  const damage = { value: new T.Vector4(0,0,0,0) };
  const finishKind = kind === 'vehicle' || kind === 'player' || kind === 'poncho' ? kind : 'fabric';
  material.customProgramCacheKey = () => key + '-' + finishKind;
  material.onBeforeCompile = (s, renderer) => {
    prior.call(material,s,renderer);
    s.vertexShader = 'varying vec3 vHide;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vHide = position;`);
    const vehicle = kind === 'vehicle';
    if (vehicle) s.uniforms.dent = damage;
    if (kind === 'poncho') {
      s.uniforms.hem = damage;
      s.vertexShader = 'uniform vec4 hem;\n' + s.vertexShader.replace('#include <morphtarget_vertex>', `
        #include <morphtarget_vertex>
        float loose = 1.-smoothstep(1.0,1.59,position.y);
        transformed.x += loose*(hem.x-hem.w);
        transformed.z += loose*(hem.z + hem.x*position.x);
        transformed.y += loose*(hem.y + hem.x*position.x*.75);
      `);
    }
    const finish = vehicle ? `
      float soot = dent.w * (1.-smoothstep(.12,1.32,length(vHide-dent.xyz)+speck*.27));
      float dust = 1.-smoothstep(.28,1.24,vHide.y+.11*speck);
      float lacquer = smoothstep(.08,.34,vColor.g);
      vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal),viewMatrix);
      outgoingLight = mix(outgoingLight,vec3(.44,.19,.086)*ambient,
        dust*(.14+.17*speck)+.18*smoothstep(.94,1.,speck));
      outgoingLight += lacquer * ambient * (.06+.33*rim) *
        mix(vec3(.47,.2,.08),vec3(.43,.75,1.),smoothstep(-.2,.17,ray.y));
      outgoingLight *= 1.-soot*.86;
    ` : kind === 'player' ? `
      // Bind-space paint stays attached as the skeleton moves. Team dyes
      // and the dark rubber underlayer keep their diffuse response.
      float closeUp = 1.-smoothstep(3.,15.,length(vViewPosition));
      vec3 view = normalize(vViewPosition);
      vec3 ray = inverseTransformDirection(reflect(-view,normal),viewMatrix);
      float ivory = smoothstep(.16,.46,min(vColor.r,min(vColor.g,vColor.b)));
      float bright = smoothstep(.045,.21,max(vColor.r,max(vColor.g,vColor.b)));
      vec3 desert = mix(vec3(.23,.096,.042),vec3(.23,.42,.67),smoothstep(-.18,.18,ray.y));
      float glint = pow(max(0.,dot(ray,normalize(vec3(.54,.64,.52)))),24.);
      float wear = smoothstep(.89,.99,speck)*rim*closeUp;
      outgoingLight *= .93+.11*speck*closeUp;
      outgoingLight += ambient*bright*(desert*(.12+.42*rim)+vec3(.6,.51,.36)*(glint+wear)*ivory);
      if (vHide.z < -.158 && vHide.y > 2.04 && vHide.y < 2.177 && vColor.r > .45 && vColor.b < .56 && vColor.g < .9) {
        // Smooth the horizontal facets of the curved face shield.
        vec3 lens = normalize(normal + vec3(vHide.x, vHide.y-2.11, 0.)*.65);
        vec3 reflected = inverseTransformDirection(reflect(-view,lens),viewMatrix);
        float horizon = reflected.y+.055*sin(reflected.x*12.);
        vec3 tint = mix(vec3(.39,.081,.009),vec3(1.,.54,.094),smoothstep(-.04,.07,horizon));
        float line = 1.-smoothstep(.0,.087,abs(horizon-.13));
        outgoingLight = outgoingLight*.58 + ambient*(tint*.61 + vec3(1.,.91,.58)*(line*.52+rim*.57));
      }
    ` : `
      float closeUp = 1.-smoothstep(3.,13.,length(vViewPosition));
      vec2 weave = vec2(vHide.y*245.,(vHide.x+vHide.z)*181.);
      vec2 footprint = fwidth(weave);
      float thread = sin(weave.x)*sin(weave.y)*(1.-smoothstep(.8,3.1,max(footprint.x,footprint.y)));
      outgoingLight *= .94 + closeUp*(.19*thread+.16*(speck-.5));
      outgoingLight += ambient * rim * vec3(.15,.121,.088);
      ${kind === 'poncho' ? `
        // Shade the overlap beneath the short shoulder fold and the hat.
        float under = 1.-smoothstep(.0,.09,abs(vHide.y-1.599));
        float brow = smoothstep(2.23,2.34,vHide.y)*(1.-smoothstep(2.34,2.39,vHide.y));
        outgoingLight *= 1.-.23*under-.15*brow;
      ` : ''}
    `;
    s.fragmentShader = 'varying vec3 vHide;\n' + (vehicle ? 'uniform vec4 dent;\n' : '') +
      s.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 fleck = fract(floor(vHide*155.)*.1031);
        fleck += dot(fleck,fleck.yzx+33.33);
        float speck = fract((fleck.x+fleck.y)*fleck.z);
        float rim = 1.-abs(dot(normal,normalize(vViewPosition)));
        rim *= rim;
        float ambient = min(1.,.08+dot(outgoingLight,vec3(1.6)));
        ${finish}
        #include <opaque_fragment>`);
  };
  return damage.value;
}

export function vehicleFinish(root) {
  const damage = finishSurface(root.children[0].material, 'vehicle');
  const local = new T.Vector3();
  function scorch(x,y,z) {
    if (!root.visible) return;
    root.worldToLocal(local.set(x,y,z));
    const distance = local.length();
    if (distance > 6) return;
    local.clampLength(0,1.62);
    damage.set(local.x,Math.max(.6,local.y),local.z,1-distance/8);
  }
  scorch.clear = () => { damage.w = 0; };
  return scorch;
}
