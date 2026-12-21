import * as T from 'three';
import { STORES } from '../../../../server/elhalo/bunker.js';

const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Denver',month:'numeric',day:'numeric'});

// The lobby keeps its season across midnight. The duty board still changes each day.
export function santaNotice(now) {
  const [month,day]=clock.format(now).split('/').map(Number);
  if(month!==12 || day>25) return ['SANTA YA PASÓ','SE LLEVÓ HASTA LA CHAROLA'];
  if(day===25) return ['¡HOY LLEGA SANTA!','QUE NADIE TOQUE LAS GALLETAS'];
  return [day===24?'FALTA 1 DÍA':'FALTAN '+(25-day)+' DÍAS','PARA QUE LLEGUE SANTA'];
}

function placard(group, x,y,z, yaw,width, title, lines, green=false) {
  const cv=document.createElement('canvas');
  cv.width=768; cv.height=384;
  const ctx=cv.getContext('2d'), ink=green?'#123e33':'#87252a', cream='#fff0c3';
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,width/2),new T.MeshBasicMaterial({map}));
  mesh.position.set(x,y,z);
  mesh.rotation.y=yaw;
  group.add(mesh);
  const draw=rows=>{
    ctx.fillStyle=ink; ctx.fillRect(0,0,768,384);
    ctx.strokeStyle='#f8c367'; ctx.lineWidth=5; ctx.strokeRect(15,15,738,354);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle=cream; ctx.font='bold 38px monospace';
    ctx.fillText(title,384,63,604);
    ctx.fillRect(31,105,706,240);
    for(const x of [58,710]) {
      ctx.fillStyle='#f8c367'; ctx.fillText('★',x,63);
      for(const y of [128,322]) {
        ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fillStyle='#7a6750'; ctx.fill();
        ctx.fillStyle='#372c27';ctx.fillRect(x-6,y-1,12,2);
      }
    }
    ctx.fillStyle=ink;
    if(rows.length===2) {
      ctx.font='900 88px Arial'; ctx.fillText(rows[0],384,183,638);
      ctx.font='bold 43px Arial'; ctx.fillText(rows[1],384,278,618);
    } else {
      ctx.font='bold 43px monospace'; ctx.textAlign='left';
      rows.forEach((line,i)=>ctx.fillText(line,88,157+i*68,610));
    }
    map.needsUpdate=true;
  };
  if(lines) draw(lines);
  return draw;
}

export function decorateBunker(parent,parts) {
  const group=new T.Group();
  parent.add(group);
  const west=-Math.PI/2;
  // Face the two approaches into the arsenal. Keep the existing wayfinding and key hooks visible.
  const notices=[
    placard(group,64.86,.26,48.55,west,3.7,'CUENTA REGRESIVA',null),
    placard(group,71.68,-.39,54.23,0,2.64,'CUENTA REGRESIVA',null),
    placard(group,74.24,.18,29,west,3.44,'CUENTA REGRESIVA',null),
  ];
  placard(group,57.35,.27,46.15,0,4.1,'PREPARATIVOS PARA EL JEFAZO',[
    '[X] Reforzar la chimenea','[X] Dejarle leche y galletas','[ ] Sacar al perro del trineo'
  ],true);
  placard(group,56.84,.27,3.24,west,3.45,'TRANSMISIÓN DEL POLO NORTE',
    ['POSADA CANCELADA','POR ÓRDENES DE SANTA']);
  placard(group,48.14,1.52,28.6,-west,3.12,'GUARDIA DE NOCHE',
    ['NO RONCAR','LOS RENOS CONTESTAN'],true);
  placard(group,70.2,.19,33.85,Math.PI,3.4,'AVISO DE LA ARMERÍA',
    ['NO SE ENVUELVEN','GRANADAS SIN SEGURO']);
  const p=parts();
  const red=0xc72636, fir=0x096047, gold=0xffbd39, cream=0xffedb0;
  let serial=0;
  function parcel(x,y,z,w) {
    const box=[red,fir,0x28678e,0x9d204b][serial%4];
    const trim=serial++%2?cream:gold;
    const h=w*(serial%2?.86:.68);
    p.box(box,x,y+h/2,z,w,h,w*.84);
    p.box(box,x,y+h*.914,z,w*1.05,h*.19,w*.89);
    p.box(trim,x,y+h*.51,z,w*1.06,h*1.03,w*.15);
    p.box(trim,x,y+h*.51,z,w*.15,h*1.03,w*.9);
    for(const side of [-1,1]) {
      const bow=new T.TorusGeometry(.137*w,.043*w,5,12).scale(1,.57,1).rotateZ(side*.52);
      p.add(bow,trim,x+side*.13*w,y+h+w*.097,z);
    }
    p.ball(trim,x,y+h+w*.05,z,w*.076);
  }
  // The key vault's two wooden shelves, the stacked cases and the little armory fir.
  for(const [x,y,w] of [[68.48,-.65,.39],[69.02,-.65,.33],[70.7,-.65,.35],[71.38,-.65,.36],
    [69.5,-1.75,.33],[70.44,-1.75,.32],[70.88,-1.75,.38]]) parcel(x,y,59.71,w);
  parcel(67.35,-.8,54.9,.5);
  for(const [x,y,z,n] of STORES.crates) {
    if(n!==2) continue;
    parcel(x-.29,y+n*.72,z,.51);
    parcel(x+.29,y+n*.72,z+.05,.39);
  }
  for(const [x,z,w] of [[66.53,25.37,.43],[66.88,25.06,.31],[66.94,24.62,.37]]) parcel(x,-2,z,w);
  for(const z of STORES.bunks) parcel(48.74,-.052,z,.39);
  // A stocking for each key. The toes point away from the hook board.
  for(const x of [68.55,69.2,70.55,71.2]) {
    p.box(red,x,-.91,59.49,.21,.43,.073);
    p.box(cream,x,-.72,59.49,.25,.106,.092);
    p.ball(red,x+.055,-1.12,59.49,.17,.1,.06);
    p.ball(cream,x+.18,-1.12,59.49,.073,.094,.061);
  }
  for(const [x,y,z,w] of [[57.35,1.69,46.23,5.3],[70.2,1.54,24.39,7.3],[70.15,.2,59.42,4.2]]) {
    const count=Math.ceil(w/.17);
    for(let i=0;i<=count;i++) {
      const t=i/count, gx=x+w*(t-.5), gy=y-.29*Math.abs(Math.sin(2*Math.PI*t));
      p.ball(i%2?fir:0x124634,gx,gy,z,.16,.098,.09);
      if(i%2===0) p.ball(i%4?gold:red,gx,gy-.086,z-Math.sign(z-35)*.07,.066);
    }
  }
  p.finish(group,new T.MeshLambertMaterial({vertexColors:true,emissive:0x1b1110}));
  let lastDay;
  return now=>{
    const lines=santaNotice(now);
    if(lastDay===lines[0]) return;
    lastDay=lines[0];
    for(const draw of notices) draw(lines);
  };
}
