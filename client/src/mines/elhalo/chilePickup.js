import * as T from 'three';
import { CHILE_BY_ID } from '../../../../server/elhalo/chiles.js';

// Skin tone, length, bend, lobe count and radii from calyx down to tip.
// The narrow cayenne, squat bonnet and hooked scorpion read at a distance.
const varieties = {
  invis:     [0x75db30,.91,.29,3,[.02,.135,.148,.145,.133,.113,.09,.061,.034,0]],
  invuln:    [0xffc509,.65,.08,4,[.03,.23,.285,.298,.29,.272,.263,.24,.183,0]],
  instakill: [0xf3170e,1.03,.47,3,[.02,.14,.163,.145,.113,.091,.08,.056,.032,0]],
  gigante:   [0x9723e6,.86,.18,5,[.03,.245,.313,.307,.271,.217,.176,.134,.078,0]],
  schnuttin: [0xff238b,.76,.27,5,[.02,.177,.211,.198,.245,.231,.146,.057,.038,0]],
  mazo:      [0xff6304,.87,.19,4,[.02,.21,.276,.252,.159,.105,.087,.082,.057,0]],
  caballos:  [0x009fee,.94,.43,3,[.02,.123,.19,.197,.153,.113,.065,.04,.031,0]],
};

export function chileSkin(id) {
  const [,length,bend,lobes,radii]=varieties[id];
  const vertices=[],colors=[],indices=[], n=40, rings=54;
  const curve=t=>bend*(t**2.6-.28*t)+(id==='caballos' ? .102*Math.sin(2*Math.PI*t) : 0);
  const height=t=>length*(.5-t+.22*bend*t**6);
  const profile=new T.CatmullRomCurve3(radii.map((r,i)=>new T.Vector3(i,r,0)));
  for (let i=0;i<=rings;i++) {
    const t=i/rings, radius=profile.getPoint(t).y;
    const angle=Math.atan2(curve(t+.001)-curve(t),height(t)-height(t+.001));
    for (let j=0;j<n;j++) {
      const a=j*2*Math.PI/n, fold=Math.cos(lobes*a+2.7*t);
      const ripple=fold*(.055+.063*(1-t))+.019*Math.sin(a*7-16*t);
      const r=radius*(1+ripple), x=r*Math.cos(a);
      vertices.push(curve(t)+x*Math.cos(angle),height(t)+x*Math.sin(angle)+.02*fold*Math.sin(t*Math.PI),r*.91*Math.sin(a));
      const c=.91+.07*fold-.27*t;
      colors.push(c,c,c);
      const p=i*n+j,q=i*n+(j+1)%n;
      if (i) indices.push(p-n,q,p,q,p-n,q-n);
    }
  }
  // Close the socket beneath the stem.
  for (let i=1;i<n-1;i++) indices.push(0,i+1,i);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function nameplate() {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=104;
  const ctx=canvas.getContext('2d'), map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const label=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  let last;
  label.userData.write=(text,color)=>{
    if (last===text) return;
    last=text;
    ctx.clearRect(0,0,768,104);
    ctx.font='900 44px Arial, sans-serif';
    const width=Math.min(746,Math.ceil(ctx.measureText(text).width)+66);
    ctx.fillStyle='rgba(20,9,23,.91)';
    ctx.beginPath(); ctx.roundRect(384-width/2,9,width,86,16); ctx.fill();
    ctx.fillStyle=color;
    ctx.fillRect(384-width/2+16,28,7,48);
    ctx.fillStyle='#fff7de'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(text,390,54,width-66);
    map.needsUpdate=true;
  };
  return label;
}

export function makeChile(id) {
  const [hex,length]=varieties[id], color=new T.Color(hex);
  const root=new T.Group(), pod=new T.Group();
  root.add(pod);
  const skin=new T.MeshPhongMaterial({color:color.clone().multiplyScalar(.48),vertexColors:true,
    emissive:color.clone().multiplyScalar(.17),specular:0x9397a5,shininess:58});
  pod.add(new T.Mesh(chileSkin(id),skin));
  const green=new T.MeshPhongMaterial({color:0x387617,shininess:24,specular:0x42572b});
  const stem=new T.CatmullRomCurve3([[0,-.02,0],[-.025,.078,.02],[.024,.155,.04],[.112,.208,-.015],[.124,.26,-.036]]
    .map(([x,y,z])=>new T.Vector3(x,y+length/2,z)));
  pod.add(new T.Mesh(new T.TubeGeometry(stem,22,.028,9,false),green));
  for(let i=0;i<6;i++) {
    const leaf=new T.Mesh(new T.SphereGeometry(1,12,8),green);
    const a=i*Math.PI/3;
    leaf.scale.set(.048,.034,.103);
    leaf.rotation.set(.32,a,0,'YXZ');
    leaf.position.set(.057*Math.sin(a),length/2-.004,.057*Math.cos(a));
    pod.add(leaf);
  }

  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'), fade=ctx.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,'white'); fade.addColorStop(.42,'rgba(255,255,255,.48)'); fade.addColorStop(1,'transparent');
  ctx.fillStyle=fade; ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(canvas);
  const glow={map,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  const pool=new T.Mesh(new T.PlaneGeometry(1.85,1.85),new T.MeshBasicMaterial(glow));
  pool.rotation.x=-Math.PI/2; pool.position.y=.036; // shop tiles sit .03 above the collision floor
  const aura=new T.Sprite(new T.SpriteMaterial({...glow,opacity:.24}));
  aura.scale.setScalar(1.6);
  const dust=new T.BufferGeometry();
  const particles=new T.Float32BufferAttribute(new Float32Array(24*3),3);
  dust.setAttribute('position',particles);
  const sparks=new T.Points(dust,new T.PointsMaterial({...glow,size:.073}));
  sparks.frustumCulled=false;
  const label=nameplate();
  root.add(pool,aura,sparks,label);
  root.userData.animate=(time,distance,english,still,remaining=0)=>{
    pod.visible=aura.visible=sparks.visible=!remaining;
    label.visible=distance<5.5;
    if (label.visible) {
      const spec=CHILE_BY_ID[id];
      const timer=remaining ? ' · '+Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0') : '';
      label.userData.write((english ? spec.en : spec.name)+timer,'#'+color.getHexString());
      const size=Math.max(1.45,distance*.61);
      label.scale.set(size,size*104/768,1);
      label.position.y=remaining ? .55 : 1.42;
      label.material.opacity=Math.min(1,(5.5-distance)*2);
    }
    if (remaining) { pool.material.opacity=.18; return; }
    const t=still ? .4 : time, wave=Math.sin(t*3);
    let lift=.045*wave, yaw=t*.87, tilt=.12;
    switch(id) {
      case 'invis': aura.material.opacity=.18+.13*wave; yaw=t*.54; break;
      case 'invuln': tilt=.24*Math.sin(t*2); yaw=t*1.28; break;
      case 'instakill': tilt=.35+.16*wave; yaw=t*1.75; break;
      case 'gigante': lift=.084*Math.sin(t*1.7); yaw=t*.42; break;
      case 'schnuttin': lift=.15*Math.abs(Math.sin(t*3.6))-.06; tilt=.28*Math.cos(t*5); break;
      case 'mazo': tilt=.53*Math.sin(t*2.8); break;
      case 'caballos': tilt=.34*Math.sin(t*2); lift=.075*Math.sin(t*4); yaw=-t; break;
    }
    pod.rotation.set(0,yaw,tilt,'YXZ');
    pod.position.y=aura.position.y=.69+lift;
    pool.material.opacity=.61+.13*wave;
    for (let i=0;i<particles.count;i++) {
      const f=(i*.618+t*.43)%1, a=i*2.4+t*1.7, r=.32+.19*Math.sin(i*47)**2;
      particles.setXYZ(i,r*Math.cos(a),.08+1.28*f,r*Math.sin(a));
    }
    particles.needsUpdate=true;
  };
  return root;
}
