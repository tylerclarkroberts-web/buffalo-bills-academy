import * as T from 'three';

export const MOLTEN = -4.27;
export const IMPACT = 2.4;
const { sin, cos, max, min } = Math;
const braziers = [[-3, 1, -.7], [3, 1, -.7], [-1.7, 2, -4], [1.7, 2, -4]];

const vertex = `
  varying vec2 v;
  void main(){
    v = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;
const convection = `
  varying vec2 v;
  uniform float t, impact;
  float hash(vec2 p){
    vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
    h += dot(h,h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float noise(vec2 p){
    vec2 f = fract(p), b = floor(p);
    f *= f * (3. - 2. * f);
    return mix(mix(hash(b),hash(b + vec2(1,0)), f.x),
      mix(hash(b + vec2(0,1)),hash(b + vec2(1,1)), f.x),f.y);
  }
  float current(vec2 p){
    return .57 * noise(p) + .29 * noise(p*2.06) + .14 * noise(p*4.31);
  }
`;
const pool = convection + `
  void main(){
    vec2 p = (v-.5) * 7.24;
    float r = length(p - vec2(0.,1.35));
    float wave = exp(-abs(r-1.85*impact)*5.);
    vec2 drift = vec2(current(p * 1.31+t*.16),current(p*1.71-t*.11));
    float stone = current((p+drift*.78)*1.96 + .39*t);
    float fissure = abs(stone-.523);
    vec3 crust = vec3(.051,.006,.012) * (1.+3.*noise(p*31.));
    vec3 magma = mix(vec3(1.4,.048,.001), vec3(3.,1.2,.025),exp(-39.*fissure));
    vec3 c = mix(magma,crust,smoothstep(.044,.175,fissure));
    c += vec3(2.,.39,.05) * (wave+exp(-r*2.)*1.23);
    c *= 1.12 - smoothstep(2.3,3.7,length(p))*.61;
    gl_FragColor = vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const plume = convection + `
  uniform float seed;
  void main(){
    vec2 p = vec2((v.x-.5)*2.,v.y);
    vec2 shift = vec2(seed,-t*2.24);
    float a = current(p * vec2(2.,2.5)+shift);
    float b = current(p * vec2(5.,3.5)+shift*1.4);
    float tip = p.y + .51*(a-.5) + .29*(b-.5);
    float d = abs(p.x+(a-.5)*(.43+p.y)) + tip*.57;
    vec3 c = mix(vec3(4.,1.6,.25), vec3(2.3,.04,.002), smoothstep(.09,.54,d));
    float alpha = (1.-smoothstep(.33,.57,d)) * (1.-smoothstep(.68,1.,p.y));
    alpha *= smoothstep(0.,.104,p.y);
    gl_FragColor = vec4(c,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function halo(color) {
  const mat = new T.ShaderMaterial({
    vertexShader: vertex, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(color) }, energy: { value: 1 } },
    fragmentShader: `
      varying vec2 v;
      uniform vec3 tint;
      uniform float energy;
      void main(){
        float a = max(0.,1.-length(v-.5)*2.);
        gl_FragColor = vec4(tint, energy*a*a*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(new T.PlaneGeometry(), mat);
}

// One point cloud for rising cinders and the short outward spray on impact.
function embers(scene) {
  const count = 365;
  const geo = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(count*3), 3);
  geo.setAttribute('position', pos);
  const sparks = new T.Points(geo, new T.PointsMaterial({
    color: 0xffad4e, size: .023, transparent: true, opacity: .85,
    depthWrite: false, blending: T.AdditiveBlending,
  }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  return (t, impact) => {
    for (let i = 0; i < count; i++) {
      const seed = (i*.67137)%1;
      const angle = i * 2.4 + t*.57;
      const plume = i < 76;
      const p = (t*(.16+seed*.31) + i*.3377)%1;
      const [x,y,z] = i < 205 ? braziers[i % 4] : [0,MOLTEN,3.6];
      if (plume) {
        const f = impact*(2.8+seed*2.3);
        pos.setXYZ(i, sin(angle)*f*.43, MOLTEN+impact*(5.5+seed*4-10*impact), 2.25+cos(angle)*f*.43);
      } else {
        const r = i < 205 ? p*.52 : .54 + 2.53*seed;
        pos.setXYZ(i, x+r*sin(angle), y+(i<205 ? 2.35 : 5.71)*p, z+r*cos(angle));
      }
    }
    pos.needsUpdate = true;
  };
}

export function ritualFire(scene) {
  const uniforms = { t: {value:0}, impact: {value:-10} };
  const lava = new T.Mesh(new T.CircleGeometry(3.62,64), new T.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: pool,
  }));
  lava.rotation.x = -Math.PI/2;
  lava.position.set(0,MOLTEN,3.6);
  scene.add(lava);

  const fires = [...braziers];
  for (let i=0; i<12; i++) fires.push([2.58*sin(i*1.77),MOLTEN,3.6+2.58*cos(i*1.77)]);
  const flicker = torches(scene, [...fires,[0,MOLTEN,2.25]], uniforms, true);
  const cinders = embers(scene);
  const clock = halo(0xffdf8d);
  clock.position.set(0,3,-4.48);
  const sky = halo(0xffbd5e);
  sky.position.set(0,6,-4.37);
  sky.scale.set(2.1,13,1);
  scene.add(clock,sky);
  return (t, impact, open, camera) => {
    uniforms.t.value = t;
    uniforms.impact.value = impact;
    cinders(t, impact);
    clock.scale.setScalar(4+open*7);
    clock.material.uniforms.energy.value = open*.31;
    sky.material.uniforms.energy.value = open*.34;
    flicker(t,impact,camera);
  };
}

function torches(scene, fires, uniforms, eruption) {
  const sheet = new T.PlaneGeometry();
  const flames = fires.map(([x,y,z],i) => {
    const flame = new T.Mesh(sheet, new T.ShaderMaterial({
      uniforms: { ...uniforms, seed: {value:i*63.73} },
      vertexShader: vertex, fragmentShader: plume, transparent: true, depthWrite: false,
    }));
    const glow = halo(0xff6523);
    const base = new T.Vector3(x,y,z);
    scene.add(flame, glow);
    return { flame, glow, base };
  });
  return (t, impact, camera) => {
    for (const [i,{flame, glow, base}] of flames.entries()) {
      const burst = eruption && i === fires.length-1;
      const heat = burst ? max(0,1-Math.abs(impact-.17)*2.3)*4.5 : !eruption || i<4 ? 1.14 : 1.83;
      flame.visible = glow.visible = heat>.02;
      if (!flame.visible) continue;
      const h = heat*(1+.085*sin(t*8.7+i*1.4));
      flame.position.copy(base);
      flame.position.y += h*.35;
      flame.scale.set(h*1.1,h,1);
      glow.position.copy(flame.position);
      glow.material.uniforms.energy.value = burst ? min(heat,1.4) : .44;
      glow.scale.setScalar(h*2.4);
      glow.quaternion.copy(camera.quaternion);
      flame.quaternion.copy(camera.quaternion);
    }
  };
}

export function pressFire(scene, bowls) {
  const uniforms = { t:{value:0}, impact:{value:-10} };
  const lava = new T.Mesh(new T.PlaneGeometry(10,12), new T.ShaderMaterial({
    uniforms, vertexShader:vertex, fragmentShader:pool,
  }));
  lava.rotation.x = -Math.PI/2;
  lava.position.set(0,-2.6,-1.8);
  scene.add(lava);
  const flicker = torches(scene, bowls, uniforms, false);
  const beacon = halo(0xffbd72);
  beacon.position.set(0,1.3,-5.9);
  scene.add(beacon);
  return (t,camera,lift) => {
    uniforms.t.value = t;
    flicker(t,-10,camera);
    beacon.scale.set(7,9,1);
    beacon.material.uniforms.energy.value = lift*.67;
  };
}

// Wide lake below the survey bridge. The stairs and upper gallery sit well
// above it, so the same torches and lava need no second pass or cutaway.
export function pyramidFire(scene, bowls) {
  const uniforms = { t:{value:0}, impact:{value:-10} };
  const lava = new T.Mesh(new T.PlaneGeometry(82,84), new T.ShaderMaterial({
    uniforms, vertexShader:vertex, fragmentShader:pool,
  }));
  lava.rotation.x = -Math.PI/2;
  lava.position.set(0,-3.66,-4);
  scene.add(lava);
  const flicker = torches(scene, bowls, uniforms, false);
  return (t,camera) => {
    uniforms.t.value = t;
    flicker(t,-10,camera);
  };
}
