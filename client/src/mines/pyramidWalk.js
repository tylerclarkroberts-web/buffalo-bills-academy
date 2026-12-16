import * as T from 'three';
import { disposeTree, randomStream } from '../valley/facets.js';
import { buildPyramid, chamberBack } from './pyramidCourt.js';
import { makePyramidRoute } from './pyramidRoute.js';
import { pyramidFire } from './ritualFire.js';

const { sin, cos, PI } = Math;
const { smoothstep, clamp } = T.MathUtils;

function motes(scene) {
  const pos = new T.Float32BufferAttribute(new Float32Array(416*3),3);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',pos);
  const dust = new T.Points(geo,new T.PointsMaterial({
    color:0xffcb72,size:.031,transparent:true,depthWrite:false,opacity:.73,blending:T.AdditiveBlending,
  }));
  dust.frustumCulled=false;
  scene.add(dust);
  const rand=randomStream(131313);
  const seeds=Array.from({ length:pos.count },(_,i) => i<306
    ? [(rand()-.5)*34,rand()*32-4,-2,16]
    : [(rand()-.5)*11,-1.5-rand()*20,5.4,4.3]);
  return t => {
    seeds.forEach(([x,z,y,h],i) => {
      const p=(i*.16753+t*((i%11)*.003+.046))%1;
      pos.setXYZ(i,x+sin(i+t*.8)*.17,y+p*h,z+cos(i*.27+t*.51)*.19);
    });
    pos.needsUpdate=true;
  };
}

function lighting(scene) {
  const sun = new T.DirectionalLight(0xffd39e,2.28);
  sun.position.set(-18,25,12);
  sun.target.position.set(0,3,1);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:22,bottom:-20,near:.6,far:64});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.036;
  sun.shadow.bias=-.0003;
  const rim=new T.DirectionalLight(0x8cb6ff,1.49);
  rim.position.set(6,11,-16);
  const beacon=new T.PointLight(0xffa744,32,12);
  beacon.position.set(0,7.81,1.63);
  const lamps=[-1,1].map(() => new T.PointLight(0xff712b,14,8));
  const lamp=new T.PointLight(0xffdfac,4.21,8);
  const fill=new T.HemisphereLight(0xb5d3ff,0xf07549,1.11);
  scene.add(sun,sun.target,rim,beacon,lamp,fill,...lamps);
  return {
    tick(camera,t) {
      const {x,y,z} = camera.position;
      lamp.position.set(x,y+.28,z);
      const inside=smoothstep(-z,1,4);
      fill.intensity=1.11-inside*.51;
      lamp.intensity=4.88+inside*3.32;
      for (const [i,L] of lamps.entries()) {
        const s=i?1:-1;
        const fireZ = z>18 ? 21.55 : z>11.9 ? 14.57 : z>0 ? 9.29 : z>-11 ? -5.813 : -16.63;
        L.position.set(s*(fireZ>0 ? 3.06 : 2.436),fireZ>0 ? 1.68 : 7.17,fireZ);
        const fade=1-smoothstep(Math.abs(fireZ-z),3,5.3);
        L.intensity=(13.4+.69*sin(t*7.31+i)+.39*cos(t*11.73))*fade;
      }
    },
    dispose() { sun.shadow.dispose(); },
  };
}

export function makePyramidWalk(chamberScene,press) {
  const scene=new T.Scene();
  scene.background=new T.Color(0x180e24);
  scene.fog=new T.FogExp2(0x362344,.022);
  const {gate,dial,lights}=buildPyramid(scene);
  const fire=pyramidFire(scene,lights);
  const dust=motes(scene);
  const light=lighting(scene);
  const {back:wall,leaves,closeBehind}=chamberBack(chamberScene);
  const lantern=new T.PointLight(0xffce92,8,6);
  wall.add(lantern);
  const move=makePyramidRoute();
  let stride=0;

  function draw(camera,{phase,input,dt=0,time=0,still=false}) {
    const r=move(phase,input,dt,still);
    const {x,y,z,yaw,pitch}=r;
    const chamber = phase !== 'explore';
    const t=still ? 0 : time;
    wall.visible=chamber;
    if (chamber) {
      if (press && press.parent!==wall) closeBehind(gate,press);
      leaves[0].position.x=-1.51*r.gap;
      leaves[1].position.x=1.51*r.gap;
      lantern.position.set(x,y+.3,z);
      lantern.intensity=9*smoothstep(z,9,14);
    }
    stride+=r.walked*3.86;
    const bob=still || !r.moving ? 0 : .019*sin(stride);
    // Keep the top landing visible on the incline. Facing the other way
    // tips the view down the stairs instead of into the ceiling.
    const slope = smoothstep(z,-1.29,2.97) * (1-smoothstep(z,8,15.6));
    const rise = chamber ? .139*cos(yaw)*(1-smoothstep(z,0,3.6))
      : cos(yaw)*(.405*slope+.211*smoothstep(z,10.9,17));
    camera.fov = 66 + 11*clamp((1-camera.aspect)*2,0,1);
    camera.far = chamber ? 62 : 118;
    camera.position.set(x,y+bob,z);
    camera.rotation.set(clamp(pitch+rise,-1.13,1.15),-yaw,0,'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (!chamber) {
      gate.position.y=4.324*(1-smoothstep(z, .65, 4.75));
      dial.rotation.z=-Math.floor(t*1.33)*2*PI/13;
      light.tick(camera,t);
      fire(t,camera);
      dust(t);
    }
    return r;
  }

  return {
    scene,draw,
    hide() { wall.visible=false; },
    dispose() {
      light.dispose();
      disposeTree(wall);
      disposeTree(scene);
    },
  };
}
