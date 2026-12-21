import * as T from 'three';

// All crystals, shattered fragments and lodged steel spikes share two batches.
export function alienEffects(scene, small, calm) {
  const beams = new Map(), spare = [], pins = [], shards = [];
  const pose = new T.Object3D(), color = new T.Color(), axis = new T.Vector3();
  function batch(geo, count) {
    const m = new T.InstancedMesh(geo,new T.MeshBasicMaterial(),count);
    m.count=0;
    m.frustumCulled=false;
    scene.add(m);
    return m;
  }
  const gems = batch(new T.OctahedronGeometry(1),small ? 160 : 320);
  const bolts = batch(new T.CylinderGeometry(.65,1,1,7).rotateX(Math.PI/2),64);
  function part(mesh,x,y,z,dir,r,len,tint) {
    if (mesh.count>=mesh.instanceMatrix.count) return;
    pose.position.set(x,y,z);
    pose.lookAt(x+dir.x,y+dir.y,z+dir.z);
    pose.scale.set(r,r,len);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix);
    mesh.setColorAt(mesh.count++,color.setHex(tint));
  }

  function makeBeam() {
    const group = new T.Group();
    const tube = new T.CylinderGeometry(1,1,1,12,1,true).rotateX(Math.PI/2);
    for (const [r,tint,opacity] of [[.011,0xffffff,1],[.024,0x19eaff,.45],[.04,0x008aff,.16],[.062,0x008aff,.07]]) {
      const m = new T.Mesh(tube,new T.MeshBasicMaterial({color:tint,transparent:true,depthWrite:false,
        blending:T.AdditiveBlending,fog:false}));
      m.scale.set(r,r,1);
      m.material.userData.alpha=opacity;
      group.add(m);
    }
    const tip = new T.Mesh(new T.IcosahedronGeometry(.13,1),new T.MeshBasicMaterial({
      color:0x50faff,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    }));
    scene.add(group,tip);
    return {group,tip};
  }
  function focus(by,t,origin,end,target) {
    let b=beams.get(by);
    if (!b) {
      b=spare.pop() || makeBeam();
      beams.set(by,b);
    }
    if (b.target!==target || !(t-b.last<.2)) b.start=t;
    Object.assign(b,{last:t,origin,end,target});
    return Math.min(1,(t-b.start)/1.2);
  }
  function drawBeams(t,local,muzzle,aim) {
    for (const [id,b] of beams) {
      const age=t-b.last;
      if (age>.18) {
        b.group.visible=b.tip.visible=false;
        spare.push(b);
        beams.delete(id);
        continue;
      }
      const a=muzzle(id) || b.origin, end=id===local ? aim() : b.end;
      const power=Math.min(1,(t-b.start)/1.2);
      const strength=Math.min(1,(.18-age)/.065);
      const width=(1+power*.8)*(calm ? 1 : 1+.05*Math.sin(t*42));
      b.group.visible=true;
      b.group.position.set((a.x+end.x)/2,(a.y+end.y)/2,(a.z+end.z)/2);
      b.group.lookAt(end.x,end.y,end.z);
      b.group.scale.set(width,width,Math.hypot(a.x-end.x,a.y-end.y,a.z-end.z));
      for (const layer of b.group.children) layer.material.opacity=layer.material.userData.alpha*strength;
      b.tip.visible=end.contact;
      b.tip.position.copy(end);
      b.tip.scale.setScalar(width);
      b.tip.material.opacity=.76*strength;
    }
  }

  function shatter(t,x,y,z) {
    const n=calm ? 5 : small ? 17 : 32;
    for (let i=0;i<n;i++) {
      const a=i*2.4, speed=(calm ? 1 : 4+Math.random()*8);
      shards.push({t,x,y,z,vx:Math.cos(a)*speed,vy:Math.random()*speed,vz:Math.sin(a)*speed});
    }
    if (shards.length>96) shards.splice(0,shards.length-96);
  }
  function pin(t,target,x,y,z,dx,dy,dz) {
    if (pins.length>=16) pins.shift();
    const dir=new T.Vector3(dx,dy,dz).normalize();
    // Deflect the shaft on lodging so the fletching clears the reticle.
    if (target) {
      dir.y-=.23;
      dir.x+=dz*.18;
      dir.z-=dx*.18;
      dir.normalize();
    }
    pins.push({t,target,x,y,z,dir});
  }
  function draw(t,local,muzzle,aim,enemies,players,stats) {
    drawBeams(t,local,muzzle,aim);
    gems.count=bolts.count=0;
    for (const group of [enemies,players]) for (const e of group.values()) {
      if (!e.needles || !e.m.root.visible || (e.flags&256 && !(e.flags&512))) continue;
      const p=e.m.root.position, st=stats[e.type];
      const r=st?.radius || .38, h=st?.height || 1.8;
      for (let i=0;i<e.needles;i++) {
        const a=e.m.root.rotation.y+(i%2 ? -1 : 1)*(.9+(i%3)*.37);
        axis.set(Math.sin(a),.85,Math.cos(a)).normalize();
        const x=p.x+axis.x*r*1.25,y=p.y+h*(.64+.07*(i%4)),z=p.z+axis.z*r*1.25;
        part(gems,x,y,z,axis,.12,.51,0xf420bc);
        part(gems,x+axis.x*.18,y+axis.y*.18,z+axis.z*.18,axis,.064,.31,0xffbeff);
      }
    }
    for (let i=shards.length-1;i>=0;i--) {
      const s=shards[i], u=t-s.t;
      if (u>.68) { shards.splice(i,1); continue; }
      const d=u/(1+u*1.9), size=1-u/.68;
      axis.set(s.vx,s.vy-14*u,s.vz);
      part(gems,s.x+s.vx*d,s.y+s.vy*d-5*u*u,s.z+s.vz*d,axis,.084*size,.41*size,i%3 ? 0xff29cd : 0xffceff);
    }
    for (let i=pins.length-1;i>=0;i--) {
      const p=pins[i], e=p.target, d=p.dir;
      if (t-p.t>3 || (e && !e.m.root.parent)) { pins.splice(i,1); continue; }
      if (e && (!e.m.root.visible || (e.flags&256 && !(e.flags&512)))) continue;
      const at=e?.m.root.position;
      const x=at?.x ?? p.x, y=at ? at.y+(stats[e.type]?.height || 1.8)*.57 : p.y, z=at?.z ?? p.z;
      for (const [offset,r,len,tint] of [[-.35,.071,2.25,0x8594ac],[-1.35,.115,.27,0x262434],[-1.42,.123,.077,0xff9021]]) {
        part(bolts,x+d.x*offset,y+d.y*offset,z+d.z*offset,d,r,len,tint);
      }
    }
    for (const m of [gems,bolts]) {
      m.visible=m.count>0;
      if (m.visible) m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    }
  }
  return {focus,pin,shatter,draw};
}
