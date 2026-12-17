import * as THREE from 'three';
import { FLOOD, canyonSpanX, creekWaterY, terrain } from '../../../../server/elhalo/map.js';
import { arrival, floodHeight } from '../../../../server/elhalo/flood.js';

// One moving surface, including the inclined face of the surge. The shared
// travel times let the centre channel outrun the banks and split around piers.
export function buildFlood(scene, lowEnd, reduced, currents) {
  const step = lowEnd ? 2 : 1;
  const g = new THREE.PlaneGeometry(80, 156, 80/step, 156/step).rotateX(-Math.PI/2);
  const p = g.attributes.position, n = p.count;
  const flow = new THREE.BufferAttribute(new Float32Array(n*3),3);
  const times = new Float32Array(n), ground = new Float32Array(n);
  const active = [], breaks = new Uint16Array(n);
  g.setAttribute('flow',flow);
  let left, right;
  for (let i=0; i<n; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i,creekWaterY(z)-.55);
    if (x === -40) [left,right] = canyonSpanX(Math.max(-75.9,Math.min(75.9,z)));
    if (x < left-step || x > right+step || (z>76 && Math.abs(x)>3)) continue;
    times[i] = arrival(x,z);
    ground[i] = terrain(x,z);
    active.push(i);
  }
  const clock = {value:0};
  const material = new THREE.MeshLambertMaterial({
    color:0xffffff, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
  });
  material.onBeforeCompile = sh => {
    sh.uniforms.flowTime = clock;
    sh.uniforms.currents = {value: currents};
    sh.vertexShader = 'attribute vec3 flow; varying vec3 vFlow; varying vec2 vRiver;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vRiver = position.xz;
        vFlow = flow;`);
    sh.fragmentShader = 'uniform sampler2D currents; uniform float flowTime; varying vec3 vFlow; varying vec2 vRiver;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float depth = vFlow.x;
        if (vFlow.z < .01) discard;
        vec2 q = vRiver - vec2(0.,76.);
        float radius = length(q);
        // Current lines converge at the grate as the valley drains.
        float pull = (1.-smoothstep(2.,20.,radius)) * smoothstep(15.,24.,flowTime);
        float run = mix(vRiver.y-76.,-radius,pull) - flowTime*2.8;
        float across = mix(vRiver.x, q.x*5./max(1.,radius),pull);
        vec2 uv = vec2(across,run);
        vec3 swells = texture2D(currents,uv*vec2(.046,.024)).rgb - .5;
        vec3 bubbles = texture2D(currents,uv*vec2(.17,.074)+swells.xy*.21+flowTime*.026).rgb;
        float chop = 3.*swells.r + 2.*bubbles.r-1.;
        float threads = bubbles.g;
        float lace = smoothstep(.55,.8,bubbles.b+.42*swells.g);
        float foam = max(1.-smoothstep(.03,.38,depth), vFlow.y);
        foam = max(foam, pull*(.22+.58*lace));
        foam = clamp(foam*(.68+.44*chop)+(.24+.52*foam)*lace,0.,1.);
        vec3 water = mix(vec3(.10,.39,.38),vec3(.017,.15,.21),smoothstep(.1,3.2,depth));
        water *= 1.+.11*chop;
        diffuseColor.rgb = mix(water,vec3(.79,.93,.91),foam);
        diffuseColor.a = min(1.,.52+.35*smoothstep(.05,1.6,depth)+.25*foam)*vFlow.z*smoothstep(-.24,.08,depth);
      `).replace('#include <opaque_fragment>', `
        vec3 eye = normalize(vViewPosition);
        vec3 tilt = normalize(normal + vec3(.16*chop,.35*(threads-.5),0.));
        float grazing = pow(1.-clamp(dot(tilt,eye),0.,1.),3.);
        outgoingLight += vec3(.12,.18,.20)*grazing*(1.-foam);
        #if NUM_DIR_LIGHTS > 0
          float flash = max(0.,dot(reflect(-eye,tilt),directionalLights[0].direction));
          outgoingLight += directionalLights[0].color * pow(flash,44.) * .26;
        #endif
        #include <opaque_fragment>`);
  };
  const sheet = new THREE.Mesh(g,material);
  material.addEventListener('dispose', () => currents.dispose());
  sheet.visible = false;
  scene.add(sheet);
  let count = 0;
  function set(t) {
    count = 0;
    sheet.visible = t >= FLOOD.delay && t < FLOOD.duration;
    if (!sheet.visible) return;
    clock.value = reduced ? 0 : t;
    for (const i of active) {
      const x = p.getX(i), z = p.getZ(i), age = t-times[i];
      const y = floodHeight(x,z,t,times[i]);
      const wet = THREE.MathUtils.smoothstep(y-creekWaterY(z),-.06,.3);
      const crest = Math.max(0,1-Math.abs(age-.72)/.83);
      const eddy = Math.max(0,1-Math.abs(age-1.7)/1.25);
      const drain = Math.max(0,1-(x*x+(76-z)**2)/34);
      const ripple = reduced ? 0 : wet*(.06+.23*crest+.09*eddy+.14*drain)
        * (Math.sin(x*1.9+age*5)+.54*Math.cos(z*1.7-t*4.2+x*.7));
      p.setY(i,y+ripple);
      flow.setXYZ(i,y-ground[i],Math.max(crest,eddy*.52,drain),wet);
      if (y>ground[i] && wet>.4 && (crest>.42 || drain>.45 || (eddy>.4 && y-ground[i]<.9))) breaks[count++] = i;
    }
    p.needsUpdate = flow.needsUpdate = true;
    g.computeVertexNormals();
  }
  function spray(random, splash) {
    if (reduced || !count) return;
    const i = breaks[Math.floor(random()*count)];
    splash(p.getX(i),p.getY(i),p.getZ(i));
  }
  return {set, sheet, spray};
}
