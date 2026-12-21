import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import cart from './assets/cart.json' with { type: 'json' };
import { HALF_GAUGE } from '../../../../server/elhalo/map.js';
import { CART, CART_OFFSET, CALL_BOXES, railAt, stationState } from '../../../../server/elhalo/minecart.js';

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

// Enamel call box. The cart pictogram is readable from either approach,
// and the recessed switch stays down until the car reaches the platform.
function callBox(tunnel,map,box,sign) {
  const mount = new THREE.Group(), pieces = [];
  mount.position.set(box.x,box.y,box.z);
  mount.rotation.y = box.yaw;
  tunnel.add(mount);
  function part(geometry,x,y,z,hex) {
    const g = geometry.translate(x,y,z), c = new THREE.Color(hex);
    const n = g.attributes.normal, colors = new THREE.BufferAttribute(new Float32Array(n.count*3),3);
    for (let i=0;i<n.count;i++) {
      const light = .7+.25*n.getZ(i)+.27*n.getY(i);
      colors.setXYZ(i,c.r*light,c.g*light,c.b*light);
    }
    g.setAttribute('color',colors);
    pieces.push(g);
  }
  const block = (w,h,d,...args) => part(new THREE.BoxGeometry(w,h,d),...args);
  const disk = (r,d,...args) => part(new THREE.CylinderGeometry(r,r,d,16).rotateX(Math.PI/2),...args);
  block(.065,1.88,.08,0,1.04,-.23,0x332821);
  block(.41,.66,.42,0,.08,-.24,0x593725);
  block(.39,.64,.04,0,.08,-.02,0xe2a13f);
  block(.34,.59,.015,0,.08,.003,0x342d25);
  block(.47,.045,.55,0,.42,-.18,0x814128);
  disk(.134,.04,0,0,.026,0xc7803f);
  disk(.112,.03,0,0,.054,0x261817);
  for (const side of [-1,1]) {
    for (const y of [-.18,.34]) disk(.014,.016,side*.14,y,.014,0xb18a60);
    disk(.023,.012,side*.057,.171,.015,0xffe9ad);
  }
  block(.172,.066,.012,0,.234,.016,0xffe9ad);
  block(.21,.018,.014,0,.272,.016,0xffe9ad);
  // Steel handle guards, a fluted conduit and a riveted instruction plate.
  for(const side of [-1,1]) {
    block(.027,.52,.09,side*.207,.045,.016,0x806344);
    for (const y of [-.18,.26]) disk(.017,.022,side*.207,y,.063,0xd4ac70);
    for(let i=0;i<7;i++) block(.127,.017,.033,side*.12,-.37-i*.049,-.116,0xab7d49);
  }
  block(.56,.22,.23,0,.588,-.159,0x493326);
  if(sign) {
    const plate=sign([box.stop===CART.top?'02  /  PRESA':'01  /  MINA','LLAMAR'],.51,.177,
      {bg:'#372319',fg:'#fff2b3',font:'bold 39px monospace'});
    plate.position.set(0,.588,-.038);mount.add(plate);
  }
  mount.add(new THREE.Mesh(mergeGeometries(pieces),new THREE.MeshBasicMaterial({map,vertexColors:true,fog:false})));
  const button = new THREE.Mesh(new THREE.CylinderGeometry(.083,.096,.057,24).rotateX(Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xe94322,map,fog:false}));
  const pilot = new THREE.Mesh(new THREE.BoxGeometry(.15,.032,.014),new THREE.MeshBasicMaterial({fog:false}));
  pilot.position.set(0,.33,.018);
  mount.add(button,pilot);
  return (d,dir) => {
    const state = stationState(box.stop,d,dir);
    button.position.z = state === 'arriving' ? .052 : .088;
    pilot.material.color.set({call:0x71ffae,arriving:0xffbe32,busy:0xef4821,parked:0x544637}[state]);
  };
}

export function buildRailway(tunnel,map,sign) {
  const stations = CALL_BOXES.map(box => callBox(tunnel,map,box,sign));
  const car = casting({iron:0x52423b, strap:0x6e5141, rivet:0xd79449, ochre:0xc07737, rust:0x983d20, brass:0xe2ad5d},map);
  const wheel = casting({tread:0x493a32, hub:0xb06638},map), wheels=[];
  // Steel rub rails and grab loops follow the truck on its grade.
  const hardware=[];
  for(const side of [-1,1]) {
    for(const h of [.52,.91]) hardware.push(new THREE.BoxGeometry(.035,.046,1.45).translate(side*.513,h,0));
    for(const z of [-.52,.52]) {
      hardware.push(new THREE.BoxGeometry(.065,.55,.067).translate(side*.51,.726,z));
      for(const h of [.55,.88])
        hardware.push(new THREE.CylinderGeometry(.029,.029,.035,6).rotateZ(Math.PI/2).translate(side*.553,h,z));
    }
    const handle=new THREE.CatmullRomCurve3([[-.24,.9,.752],[-.24,.93,.858],[0,.93,.878],[.24,.93,.858],[.24,.9,.752]]
      .map(([x,y,z])=>new THREE.Vector3(x,y,side*z)));
    hardware.push(new THREE.TubeGeometry(handle,16,.024,7));
    if(sign){
      const serial=sign(['M-07'],.45,.212,{bg:'#4b3023',fg:'#f4dca8',font:'bold 82px monospace'});
      serial.position.set(side*.534,.73,0);serial.rotation.y=side*Math.PI/2;car.add(serial);
    }
  }
  car.add(new THREE.Mesh(mergeGeometries(hardware),new THREE.MeshBasicMaterial({map,color:0x756554,fog:false})));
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
  car.scale.x=HALF_GAUGE/.46;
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
  // Mount the winch on the wall while the pulley follows the siding.
  const mount=new THREE.Group();
  mount.position.x=CART_OFFSET-1.42;
  winch.add(mount);
  const drum=new THREE.Group();
  drum.position.set(-1.28,1.37,.22);
  mount.add(drum);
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
  const bracket=new THREE.Mesh(new THREE.BoxGeometry(.42,.97,.72),metal);
  bracket.position.set(-1.5,1.37,.22);
  mount.add(bracket);
  const ribs=[];
  for(const side of [-1,1]) {
    ribs.push(new THREE.BoxGeometry(.22,1.93,.08).translate(-1.587,.97,.22+side*.345));
    for(let j=0;j<5;j++) ribs.push(new THREE.CylinderGeometry(.037,.037,.12,6)
      .rotateZ(Math.PI/2).translate(-1.47,.34+j*.37,.22+side*.345));
  }
  ribs.push(new THREE.BoxGeometry(.53,.13,.92).translate(-1.47,.94,.22));
  mount.add(new THREE.Mesh(mergeGeometries(ribs),new THREE.MeshBasicMaterial({map,color:0x906b43,fog:false})));
  const lead=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,.137,-.18),new THREE.Vector3(0,.13,.07),
    new THREE.Vector3(-.075,.21,.18),new THREE.Vector3(mount.position.x-1.16,1.27,.36),
  ]);
  winch.add(new THREE.Mesh(new THREE.TubeGeometry(lead,16,.023,6),hemp));
  let last, lastDir;
  return (d, time, dir) => {
    tunnel.userData.flicker(time);
    if (lastDir !== dir || (!dir && last !== d)) {
      for (const update of stations) update(d,dir);
      lastDir = dir;
    }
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
