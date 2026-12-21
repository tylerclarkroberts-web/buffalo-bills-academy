// Each vehicle stays one draw. The chassis, wheel tread and hubs share the
// same transform in the colour and shadow passes, even before the GLB loads.
import * as T from 'three';
import { groundAt, waterAt } from '../../../../server/elhalo/map.js';

const clamp=(x,k)=>Math.min(k,Math.max(-k,x));
export function suspension(body, halfTrack = 1, radius = .5, front = -1.25, rear = 1.25) {
  const axle = {value:new T.Vector4(halfTrack,radius,front,rear)};
  const flats = {value:new T.Vector4()};
  const wheelbase = rear - front;
  const roll={value:new T.Vector4(0,0,0,0)}, steer={value:0}, springs={value:new T.Vector4(0,0,0,0)};
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  body.customDepthMaterial=depth;
  body.material.addEventListener('dispose',()=>depth.dispose());
  for (const m of [body.material,depth]) {
    m.customProgramCacheKey=()=>'vehicle-suspension';
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{roll,steer,springs,axle,flats});
      s.vertexShader=`
        attribute float wheel;
        uniform float steer;
        uniform vec4 roll;
        uniform vec4 springs, axle, flats;
        mat3 spinWheel() {
          float a=wheel<2.5 ? steer : 0.;
          float r=roll[int(wheel)-1];
          float c=cos(a), s=sin(a), x=cos(r), y=sin(r);
          return mat3(c,0.,-s, s*y,x,c*y, s*x,-y,c*x);
        }
      `+s.vertexShader.replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        if (wheel>.5) objectNormal=spinWheel()*objectNormal;
      `).replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if (wheel>.5) {
          int i=int(wheel)-1;
          vec3 hub=vec3(i%2==0 ? -axle.x : axle.x,axle.y,i<2 ? axle.z : axle.w);
          transformed=spinWheel()*(position-hub)+hub;
          transformed.y*=1.-.38*flats[i];
          transformed.y+=springs[i];
        }
      `);
    };
  }

  let lastYaw, distance=0;
  const points=Array.from({length:4},()=>new T.Vector3());
  return function ride(j,old,dt,calm,print,splash,water=waterAt,mask=0) {
    for (let i=0; i<4; i++) flats.value.setComponent(i, (mask >> i) & 1);
    const dx=j.x-old.x, dz=j.z-old.z, delta=Math.hypot(dx,dz);
    const reset=lastYaw==null || delta>2 || dt<=0;
    const sin=Math.sin(j.yaw), cos=Math.cos(j.yaw);
    const amount=reset?1:1-Math.exp(-dt*13);
    const turn=reset?0:j.yaw-lastYaw;
    const velocity=reset?0:-(dx*sin+dz*cos)/dt;
    const corner=reset?0:Math.atan2(Math.sin(turn),Math.cos(turn))/dt;
    lastYaw=j.yaw;
    // Remote riders only receive poses. Infer steering from curvature there.
    const inferred=Math.abs(velocity)>.5 ? clamp(Math.atan(wheelbase*corner/velocity),.56) : 0;
    steer.value=j.steer ?? steer.value+(inferred-steer.value)*amount;
    for (let i=0;i<4;i++) {
      const travel=velocity+halfTrack*(i%2?corner:-corner);
      const tread=i<2 ? travel/Math.cos(steer.value) : travel+(j.spin ?? 0);
      roll.value.setComponent(i,(roll.value.getComponent(i)-tread*dt/radius)%(2*Math.PI));
    }
    if (reset) distance=0;
    else distance+=delta;
    const mark=Math.abs(velocity)>2 && distance>.39;
    if (mark) distance=0;
    let bank=0, pitch=0;
    for (let i=0;i<4;i++) {
      const x=i%2?halfTrack:-halfTrack, z=i<2?front:rear;
      const p=points[i];
      p.set(j.x+x*cos+z*sin,0,j.z-x*sin+z*cos);
      p.y=groundAt(p.x,p.z,j.y+.4);
      const h=clamp(p.y-j.y,.28);
      bank+=h*Math.sign(x)/(4*halfTrack);
      pitch-=h*Math.sign(z)/(2*wheelbase);
      if (mark && i>=2 && Math.abs(p.y-j.y)<.45) {
        const y=water(p.x,p.z), wet=y!=null && p.y<y+.1;
        if (wet) splash?.(p); // Reduced motion only suppresses the visual marks.
        if (!calm) print(p,j.yaw,wet,y);
      }
    }
    if (!calm) {
      bank+=clamp(-velocity*corner*.003,.085);
      pitch+=clamp((j.accel ?? 0)*.004,.065);
    }
    body.rotation.z+=(bank-body.rotation.z)*amount;
    body.rotation.x+=(pitch-body.rotation.x)*amount;
    for (let i=0;i<4;i++) {
      const base=body.rotation.z*(i%2?halfTrack:-halfTrack)-body.rotation.x*(i<2?front:rear);
      const h=springs.value.getComponent(i);
      springs.value.setComponent(i,h+(clamp(points[i].y-j.y-base,.145)-h)*amount);
    }
  };
}

// A short ring of prints, aligned to the slope and fading back into the sand.
export function tyrePrints(scene) {
  const n=96, stamp=new T.Object3D(), ages=new Float32Array(n).fill(6);
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(.31,.52).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x4a291b,depthWrite:false,transparent:true,opacity:.29,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),n);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.count=0;
  scene.add(mesh);
  let next=0;
  return {
    add(p,yaw) {
      const height=(x,z)=>groundAt(p.x+x,p.z+z,p.y+.3);
      stamp.position.copy(p); stamp.position.y+=.017;
      stamp.rotation.set(Math.atan2(height(0,-.2)-height(0,.2),.4),yaw,Math.atan2(height(.2,0)-height(-.2,0),.4),'ZXY');
      stamp.updateMatrix();
      mesh.setMatrixAt(next,stamp.matrix);
      ages[next]=0;
      next=(next+1)%n;
      mesh.count=Math.min(n,mesh.count+1);
    },
    tick(dt) {
      let active=false;
      for (let i=0;i<mesh.count;i++) {
        if (ages[i]>=6) continue;
        active=true;
        const scale=clamp((6-ages[i])*.5,1);
        ages[i]=Math.min(6,ages[i]+dt);
        if (ages[i]>4) {
          const fade=(6-ages[i])*.5/scale;
          for (let j=0;j<3;j++) mesh.instanceMatrix.array[i*16+j]*=fade;
        }
      }
      if (active) mesh.instanceMatrix.needsUpdate=true;
      mesh.visible=active;
    },
  };
}
