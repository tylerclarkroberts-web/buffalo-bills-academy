import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import cart from './assets/cart.json' with { type: 'json' };
import { CART, railAt } from '../../../../server/elhalo/minecart.js';

// Blender pieces use the passage's warm local light, even at night.
function casting(finishes,map) {
  const pieces = Object.entries(finishes).map(([name,hex]) => {
    const [vertices,indices] = cart[name], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
    const faces = g.setIndex(indices).toNonIndexed().scale(.001,.001,.001);
    faces.computeVertexNormals();
    const n = faces.attributes.normal, pos = faces.attributes.position, col = new THREE.Color(hex);
    const colors = new THREE.BufferAttribute(new Float32Array(n.count*3),3);
    const uv = new THREE.BufferAttribute(new Float32Array(n.count*2),2);
    for (let i=0; i<n.count; i++) {
      const k = (.68+.26*n.getY(i)+.14*n.getX(i)-.08*n.getZ(i))*(.68+.38*pos.getY(i));
      colors.setXYZ(i,col.r*k,col.g*k,col.b*k);
      uv.setXY(i,(Math.abs(n.getX(i))>.7 ? pos.getZ(i) : pos.getX(i))*.7,
        (Math.abs(n.getY(i))>.7 ? pos.getZ(i) : pos.getY(i))*.6);
    }
    faces.setAttribute('uv',uv);
    faces.setAttribute('color', colors);
    return faces;
  });
  return new THREE.Mesh(mergeGeometries(pieces),new THREE.MeshBasicMaterial({map,vertexColors:true,fog:false}));
}

export function buildRailway(tunnel,map) {
  const car = casting({iron:0x52423b, strap:0x6e5141, rivet:0xd79449, ochre:0xc07737, rust:0x983d20, brass:0xe2ad5d},map);
  const wheel = casting({tread:0x493a32, hub:0xb06638},map), wheels=[];
  // A small soft shadow rides on the grade with the undercarriage.
  const patch = new THREE.PlaneGeometry(1.76,2.4,10,10).rotateX(-Math.PI/2);
  const uv = patch.attributes.uv, rgba = new THREE.BufferAttribute(new Float32Array(uv.count*4),4);
  for (let i=0; i<uv.count; i++) {
    const r = Math.hypot(uv.getX(i)-.5,uv.getY(i)-.5);
    rgba.setXYZW(i,.025,.012,.008, .62*(1-THREE.MathUtils.smoothstep(r,.18,.5)));
  }
  patch.setAttribute('color',rgba);
  const shadow = new THREE.Mesh(patch,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,fog:false}));
  shadow.position.y=.058;
  car.add(shadow);
  for (const side of [-1,1]) for (const z of [-.48,.48]) {
    const w=wheel.clone();
    w.position.set(side*.46,.251,z);
    w.scale.x=side;
    wheels.push(w);
    car.add(w);
  }
  tunnel.add(car);
  const metal=new THREE.MeshBasicMaterial({color:0x493a32, fog:false});
  const hemp=new THREE.MeshBasicMaterial({color:0xb88750, fog:false});
  // Centre cable between the rails. Draw only the paid-out length up to
  // the return sheave, then run it up to the wall-mounted winding drum.
  const guide=CART.top+1.14, count=Math.ceil((guide-CART.bottom)/.12);
  const cablePath = new THREE.CatmullRomCurve3(Array.from({length:count+1},(_,i) => {
    const p=railAt(guide-(guide-CART.bottom)*i/count);
    return new THREE.Vector3(p.x,p.y+.137,p.z);
  }));
  const rope=new THREE.Mesh(new THREE.TubeGeometry(cablePath,count,.022,5,false),hemp);
  tunnel.add(rope);
  const winch=new THREE.Group(), end=railAt(guide);
  winch.position.set(end.x,end.y,end.z);
  winch.rotation.y=Math.atan2(end.tx,end.tz);
  tunnel.add(winch);
  const pulley=wheel.clone();
  pulley.position.set(0,.25,0);
  winch.add(pulley);
  const drum=new THREE.Group();
  drum.position.set(-1.28,1.37,.22);
  winch.add(drum);
  const axle=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.47,16).rotateZ(Math.PI/2),hemp);
  drum.add(axle);
  const coils = Array.from({length:9},(_,i)=>new THREE.TorusGeometry(.2,.018,5,16)
    .rotateY(Math.PI/2).translate((i-4)*.05,0,0));
  drum.add(new THREE.Mesh(mergeGeometries(coils),new THREE.MeshBasicMaterial({color:0x916639,fog:false})));
  for (const side of [-1,1]) {
    const cheek=wheel.clone();
    cheek.position.x=side*.24;
    cheek.scale.set(side,1.82,1.82);
    drum.add(cheek);
  }
  const bracket=new THREE.Mesh(new THREE.BoxGeometry(.16,.9,.72),metal);
  bracket.position.set(-1.5,1.37,.22);
  winch.add(bracket);
  const lead=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,.137,-.18),new THREE.Vector3(0,.13,.07),
    new THREE.Vector3(-.075,.21,.18),new THREE.Vector3(-1.16,1.27,.36),
  ]);
  winch.add(new THREE.Mesh(new THREE.TubeGeometry(lead,16,.023,6),hemp));
  let last;
  return (d, time) => {
    tunnel.userData.flicker(time);
    if (last === d) return;
    last = d;
    const p=railAt(d);
    car.position.set(p.x,p.y,p.z);
    car.rotation.set(-p.pitch,Math.atan2(p.tx,p.tz),0,'YXZ');
    for (const w of wheels) w.rotation.x=d/.147;
    rope.geometry.setDrawRange(0,30*Math.ceil(count*(guide-d)/(guide-CART.bottom)));
    pulley.rotation.x=-d/.15;
    drum.rotation.x=d/.2;
  };
}
