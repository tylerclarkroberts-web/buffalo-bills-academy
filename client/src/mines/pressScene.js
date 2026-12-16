import * as T from 'three';
import { Facets, disposeTree } from '../valley/facets.js';
import { makePressMiner } from './pressMiner.js';
import { pressFire } from './ritualFire.js';
import { rescuePose } from './timePress.js';

const { sin, cos, max, PI } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// Fill the gap between the existing stone landings. Only the slab under
// the miner's first boot moves. Its rim lights as the latch gives way.
function bridge(scene) {
  const stone = new Facets(), slab = new Facets(), rim = new Facets();
  stone.box(0,-.27,-1.795,4.41,.33,5.41,0x211922);
  for (let i=0; i<4; i++) {
    stone.box(0,-.069,-1.32-.91*i,1.73,.138,.899,i%2 ? 0x47394a : 0x4f414c);
  }
  for (const s of [-1,1]) {
    stone.box(s*1.54,-.08,-1.795,1.32,.16,5.4,0x3b3341);
    for (const x of [1.31,2.16]) stone.box(s*x,.003,-1.795,.055,.01,5.41,0xc28648);
    rim.box(s*.858,-.012,0,.04,.026,1.76,0xffffff);
    rim.box(0,-.012,s*.858,1.68,.026,.04,0xffffff);
    slab.box(s*.76,-.003,0,.04,.01,1.56,0xe3a864);
    slab.box(0,-.003,s*.76,1.49,.01,.04,0xe3a864);
    for (const z of [-.65,.65]) slab.box(s*.65,.001,z,.067,.012,.067,0xbe885d);
  }
  slab.box(0,-.071,0,1.67,.142,1.67,0x614439);
  const material = new T.MeshStandardMaterial({vertexColors:true,roughness:.7});
  const path = new T.Mesh(stone.geometry(),material);
  const plate = new T.Mesh(slab.geometry(),material);
  const seam = new T.Mesh(rim.geometry(),new T.MeshBasicMaterial({color:0x533629}));
  path.receiveShadow = plate.receiveShadow = true;
  scene.add(path,plate,seam);
  return depth => {
    plate.position.y = -.052*depth;
    seam.material.color.setRGB(.1+3*depth,.038+.19*depth,.013);
  };
}

// Continue the vault above and behind the Blender set. Portrait screens
// can see the ram's suspension as well as the drop beneath the walkway.
function vault(scene,press) {
  const f = new Facets();
  f.box(-3.56,3,1, .3,14,17,0x281a27);
  f.box(0,2.7,5.15, 8,13,.3,0x201626);
  f.box(0,-.22,5.65, 7,.41,1.32,0x2d2230);
  f.box(0,-2.56,-1.78,4.32,5,5.32,0x251c2b);
  f.box(.66,-2.55,0,.22,5,12,0x322532);
  for (const h of [-1.1,-.58,-.24]) f.box(.78,h,0,.1,.07,12,0x7c4a36);
  for (let i=-3;i<=3;i++) {
    f.box(i*1.09,2.85,4.94,1.071,5.78,.14,0x332332);
    f.box(i*1.09,2.85,4.84,.068,5.78,.12,0x7a4831);
  }
  for (const y of [.21,1.55,3.84,4.27]) {
    f.box(0,y,4.78,7.1,.08,.14,0x9e6535);
    f.box(-3.32,y,5.45,.1,.08,1.62,0x7c4a36);
  }
  for (const x of [-2.6,-1.8,1.8,2.6]) {
    f.box(x,2.36,4.65,.32,4.8,.37,0x24182a);
    for (const y of [.24,.91,2.55,3.91]) f.box(x,y,4.6,.46,.12,.49,0xa86b37);
  }
  const material = new T.MeshStandardMaterial({vertexColors:true});
  const wall = new T.Mesh(f.geometry(),material);
  wall.receiveShadow = true;
  scene.add(wall);
  const shaft = new Facets();
  shaft.box(0,7.34,0,.3,8,.3,0x633528);
  for (let i=0; i<12; i++) shaft.box(0,3.44+i*.39,0,.43,.074,.43,0xad6740);
  press.add(new T.Mesh(shaft.geometry(),material));
}

function grit(scene) {
  const points = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(156*3),3);
  points.setAttribute('position',pos);
  const cloud = new T.Points(points,new T.PointsMaterial({
    color:0xffb352, size:.037, transparent:true, opacity:.87, blending:T.AdditiveBlending, depthWrite:false,
  }));
  cloud.frustumCulled=false;
  scene.add(cloud);
  return (t,impact,x,z) => {
    for (let i=0; i<pos.count; i++) {
      const u=(i*.61803)%1, a=i*2.4;
      if (i<78) {
        const life = (u+t*(.09+i*.001))%1;
        pos.setXYZ(i,3.08*sin(a)+.15*cos(life*13),6*life-1,-2+cos(i*1.15)*4.3);
      } else if (impact>=0 && impact<1.35) {
        const r = .77+impact*(1.3+u*1.6);
        pos.setXYZ(i,x+r*sin(a),.03+impact*(2.8+3.8*u-6*impact),z+r*cos(a));
      } else pos.setXYZ(i,0,-8,0);
    }
    pos.needsUpdate = true;
  };
}

export function makePressScene({root,joints:{Press,Door}},minerModels) {
  const camera = new T.PerspectiveCamera(40,1,3,32);
  const scene = new T.Scene();
  scene.background = new T.Color(0x1d101d);
  scene.fog = new T.FogExp2(0x341623,.05);
  scene.add(root);
  vault(scene,Press);
  const miner = makePressMiner(scene,minerModels);
  const plate = bridge(scene);
  const dust = grit(scene);
  const key = new T.DirectionalLight(0xffe1ac,2.27);
  key.position.set(-3,7,3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-7,near:.1,far:18});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00035;
  key.shadow.normalBias = .016;
  const ember = new T.PointLight(0xff5518,12,7);
  const rim = new T.DirectionalLight(0x6ef7ff,1.6);
  rim.position.set(1,4,-6);
  const signal = new T.PointLight(0xffbb44,2,2.8);
  scene.add(key,rim,signal,ember,new T.HemisphereLight(0xffe8ee,0xff6d43,.81));
  const bowls = [.9,-1.8,-4.5].map(z=>[-2.99,.92,z]);
  const fire = pressFire(scene,bowls);
  Press.rotation.y = PI/2;
  function draw(aspect,hero,t,dt,still) {
    const {grip} = miner.pose(t,still);
    if (hero.group.parent !== scene) scene.add(hero.group);
    hero.group.visible = true;
    hero.pose(t,dt,{...rescuePose(t,grip,hero.height),reduced:still});

    const impact = t-2.6;
    const shock = still || impact<0 ? 0 : Math.exp(-8*impact);
    const lift = smoothstep(t,3.35,4.56);
    const latch = smoothstep(t,1.06,1.15)*(1-lift);
    plate(latch);
    const drop = clamp((t-1.95)/.65,0,1);
    Press.position.y = (4.5-2.28*smoothstep(t,1.08,1.58))*(1-drop*drop)
      -.052*latch+.18*shock*Math.abs(sin(31*impact))+4.5*lift;
    Door.position.y = 4.4*lift;
    dust(t,impact,0,0);
    ember.position.set(1.2,.48,.01);
    ember.intensity = 2+6*latch+22*shock;
    signal.position.copy(grip);
    signal.position.x += 1.14;
    signal.position.y += .58;
    signal.intensity = 2.9+1.3*smoothstep(t,3,4);

    // Keep the press, the hand and the far edge of the retreat in one shot.
    // The near plane cuts through the near wall. Move in only after the crash.
    const close = smoothstep(t,3.1,4.38);
    const angle = lerp(.16,-.62,close);
    const targetY = lerp(1.08,.55,close);
    const targetZ = lerp(1.25+.44*smoothstep(t,1.53,2.49),2.54,close);
    const shake = shock*.072*sin(impact*63);
    camera.aspect = aspect;
    const height = max(lerp(3.15,1.76,close),lerp(5.87,2.92,close)/aspect);
    camera.fov = 2*Math.atan(height/10)*180/PI;
    camera.position.set(.2+5*cos(angle),lerp(2.05,.84,close)+shake,targetZ+5*sin(angle));
    camera.lookAt(.2,targetY+shake,targetZ);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    fire(t,camera,lift);
  }
  return {
    scene,camera,draw,press:Press,
    dispose() {
      miner.dispose();
      key.shadow.dispose();
      disposeTree(scene);
    },
  };
}
