import * as T from 'three';

// One batch of overlapping, camera-facing sheets. Advect a tile of smooth noise
// through each sheet so the edges tear away independently of the firing cadence.
export function createFire(scene, small, calm) {
  const pixels = new Uint8Array(128 * 128);
  for (let i = 0; i < pixels.length; i++) pixels[i] = Math.random() * 256;
  const noise = new T.DataTexture(pixels, 128, 128, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tile: { value: noise }, time: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      varying vec3 flame;
      void main() {
        p = position.xy * 2.;
        flame = instanceMatrix[2].xyz;
        vec4 center = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
        center.xy += p * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `
      uniform sampler2D tile;
      uniform float time;
      varying vec2 p;
      varying vec3 flame;
      float n(vec2 q) { return texture2D(tile, q/128.).r - .5; }
      void main() {
        vec2 q = p * vec2(3.8, 2.4) + vec2(flame.x, -time * 5.);
        q.x += 1.4 * n(q*.6 + time*.8);
        float swirl = n(q) + .52*n(q*2.3 + time) + .24*n(q*5.1);
        vec2 edge = p;
        edge.x += .17*sin(q.y*1.8 + flame.x)*max(p.y,0.);
        float heat = 1. - length(edge) + .62*swirl - .14*p.y;
        float a = smoothstep(.04,.44,heat) * (1.-smoothstep(.75,1.,length(p))) * flame.z;
        float h = heat * flame.y;
        vec3 c = mix(vec3(.24,.012,.002),vec3(1.,.09,.003),smoothstep(.02,.32,h));
        c = mix(c,vec3(1.,.58,.025),smoothstep(.3,.74,h));
        c = mix(c,vec3(1.,.96,.63),smoothstep(.72,1.22,h));
        if (flame.y < 0.) c = vec3(.09,.066,.055);
        if (flame.y <= -2.) {
          // Blast lobes cool from the ragged outside in. Keep the last
          // pockets of hot gas visible through folds in the soot.
          float fuel = -flame.y-2.;
          float k = min(heat*.78 + fuel - .77, fuel*1.8);
          float shade = clamp(.44 + p.y*.32 + swirl*.62 - heat*.25,0.,1.);
          vec3 ash = mix(vec3(.014,.011,.009),vec3(.26,.225,.19),shade);
          c = mix(ash,vec3(.97,.058,.003),smoothstep(.04,.36,k));
          c = mix(c,vec3(1.,.52,.028),smoothstep(.32,.71,k));
          c = mix(c,vec3(1.,.98,.81),smoothstep(.65,1.01,k));
        }
        gl_FragColor = vec4(c,a);
        #include <colorspace_fragment>
      }`,
  });
  const batch = new T.InstancedMesh(new T.PlaneGeometry(), material, small ? 224 : 384);
  // The batch origin stays at world zero. Draw over water and ground decals
  // regardless of camera direction, but behind the flying sparks (order 3).
  batch.renderOrder = 2.5;
  batch.frustumCulled = false;
  batch.count = 0;
  scene.add(batch);
  const matrix = new T.Matrix4(), jets = new Map();
  // Pack seed, temperature and opacity into the unused Z column.
  function sheet(x,y,z,w,h,seed,heat,alpha) {
    if (batch.count >= batch.instanceMatrix.count) return;
    matrix.makeScale(w,h,1).setPosition(x,y,z);
    matrix.elements[8] = seed;
    matrix.elements[9] = heat;
    matrix.elements[10] = alpha;
    batch.setMatrixAt(batch.count++, matrix);
  }

  const bursts = [];
  function detonate(t,x,y,z,rocket) {
    if (bursts.length >= (small ? 4 : 7)) bursts.shift();
    bursts.push({ t,x,y,z,rocket,seed:Math.random()*60 });
  }

  function drawBursts(t) {
    for (let j=bursts.length-1; j>=0; j--) {
      const b = bursts[j], age = t-b.t;
      const life = b.rocket ? 2.05 : 1.38;
      if (age >= life) { bursts.splice(j,1); continue; }
      const u = age/life;
      const scale = (b.rocket ? 1.5 : 1) * (calm ? .76 : 1);
      const spread = 1-Math.exp(-age*10);
      const count = calm ? 4 : small ? 7 : b.rocket ? 15 : 11;
      for (let i=0; i<count; i++) {
        const a = b.seed+i*2.4, lobe = (i%5)/4;
        const r = scale*(.26+spread*(1.38-.54*lobe)+u*.52);
        const d = i ? scale*(.4+1.46*lobe)*spread : 0;
        const rise = scale*(.28+spread*(1.4-lobe)+u*(calm ? 1 : 4.5-2*lobe));
        const fuel = Math.max(0,1.43-u*(b.rocket ? 3.4 : 4.7)-lobe*.4);
        sheet(b.x+Math.cos(a)*d,b.y+rise,b.z+Math.sin(a)*d,r,r*(.93+.4*u),
          b.seed+i*8,-2-fuel,(1-u*u)*(.88-.35*u));
      }
    }
  }

  function pulse(id, t, origin, dir) {
    const prev = jets.get(id);
    const start = prev && t-prev.last < .21 ? prev.start : t;
    jets.set(id, { start, last:t, origin, dir });
  }

  function draw(t, local, eye, forward, muzzle, range, wallDist, light, enemies, center, patches = [], waterHit) {
    batch.count = 0;
    material.uniforms.time.value = t * (calm ? .45 : 1);
    for (const [id, jet] of jets) {
      const age = t-jet.last;
      if (age > .34) { jets.delete(id); continue; }
      const fade = Math.min(1, (.34-age)/.2);
      const o = id === local ? eye() : jet.origin;
      const d = id === local ? forward() : jet.dir;
      const tip = muzzle(id) || o;
      const solid = wallDist(o,d,range);
      const water = waterHit?.(o,d,solid);
      const limit = water ? water.s : solid;
      const reach = Math.min(limit, 1.2 + (t-jet.start)*53);
      const end = { x:o.x+d.x*reach, y:o.y+d.y*reach, z:o.z+d.z*reach };
      const size = Math.min(1,reach/4);
      sheet(end.x,end.y+.8*size,end.z,size,size*1.25,19,-1,.35*fade);
      if (!water && reach === limit && limit < range) {
        for (const s of [-1,1]) {
          sheet(end.x-.18*d.x+s*.42*size*d.z,end.y+.38*size,end.z-.18*d.z-s*.42*size*d.x,
            size,1.15*size,31+s*7,.92,fade);
        }
      }
      if (light && light.intensity < 20 && !calm) {
        const r = Math.min(3,reach*.72);
        light.position.set(o.x+d.x*r,o.y+d.y*r,o.z+d.z*r);
        light.color.setHex(0xff7621);
        light.intensity = (15+3*Math.sin(t*33))*fade;
      }
      const count = id === local ? (small ? 15 : 23) : 32;
      for (let i=count; i>=0; i--) {
        // Dense at the nozzle, widening toward the target.
        const u = (i/count)**1.85;
        const r = .068 + reach*u*.145;
        const roll = u*24-t*(calm ? 5 : 15);
        const x = tip.x+(end.x-tip.x)*u + r*.19*Math.sin(roll);
        const y = tip.y+(end.y-tip.y)*u + r*(.18*Math.cos(roll)+.23);
        const z = tip.z+(end.z-tip.z)*u + r*.19*Math.cos(roll);
        sheet(x,y,z,r,r*1.24,i*7,1.55-.94*u,fade*(1-.52*u));
      }
    }
    if (patches.length && light && !calm && !jets.size && light.intensity < 10) {
      const o = eye();
      let nearest = 16;
      for (const [x,y,z,remaining] of patches) {
        const dist = Math.hypot(x-o.x,y-o.y,z-o.z);
        if (dist >= nearest) continue;
        nearest = dist;
        light.position.set(x,y+.44,z);
        light.color.setHex(0xff6817);
        light.intensity = (7+1.4*Math.sin(23*t))*Math.min(1,remaining/.65);
      }
    }
    for (const [x,y,z,remaining] of patches) {
      const fade = Math.min(1,remaining/.65);
      const seed = x*5 + z*3;
      const height = fade*(.84 + (calm ? 0 : .12*Math.sin(t*9+seed)));
      // Billboard centres stay against the impacted face, including on thin walls.
      sheet(x,y+height*.32,z,1.28,.64*height,seed,.9,.95*fade);
      sheet(x,y+height*.62,z,.76,height,seed+8,1.14,fade);
      if (!small) sheet(x,y+height*.94,z,.53,.81*height,seed+15,.8,.65*fade);
    }
    for (const e of enemies) {
      if (!(e.extra & 16) || !e.m.root.visible) continue;
      const c = center(e);
      const h = Math.max(.35,c.y-e.m.root.position.y);
      for (const s of [-1,0,1]) {
        sheet(c.x+s*h*.28,c.y+(s ? .08 : .4)*h,c.z-s*h*.25,.58*h,1.24*h,53+s*11,1,.88);
      }
    }
    drawBursts(t);
    batch.visible = batch.count > 0;
    if (batch.visible) batch.instanceMatrix.needsUpdate = true;
  }
  return { pulse, detonate, draw, dispose: () => noise.dispose() };
}
