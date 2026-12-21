import * as T from 'three';
import { parts } from './winter.js';

const red=0xde1835, gold=0xffc541, white=0xfff5dc, green=0x047340;

export function ornament(kind) {
  const p=parts(), root=new T.Group();
  if(kind===2) {
    p.ball(0xc06b31,0,0,0,.16,.16,.042);
    for(const side of [-1,1]) {
      for(let i=0;i<6;i++) p.ball(0x43211a,.092*Math.sin(i),.092*Math.cos(i),.034*side,.022);
      p.add(new T.TorusGeometry(.124,.008,4,15),white,0,0,.028*side);
    }
  } else {
    p.ball([gold,white,red,green,red,0x27ddfe][kind]||red,0,0,0,kind===1?.17:.115);
    if(kind!==1) {
      p.add(new T.TorusGeometry(.026,.007,5,10),gold,0,.163,0);
      p.add(new T.CylinderGeometry(.028,.045,.045,9),gold,0,.12,0);
      p.ball(white,-.049,.054,.087,.014);
      p.ball(white,0,0,0,.118,.022,.118);
    }
  }
  return p.finish(root,new T.MeshLambertMaterial({vertexColors:true,emissive:0x342525}));
}

export function outfit(root,kind,active) {
  let decor=root.getObjectByName('winter-outfit');
  if(!decor && active) {
    const p=parts();
    if(kind==='jeep') {
      p.ball(red,0,1,-2,.18);
      p.ball(white,-.059,1.09,-2.135,.032);
      for(const s of [-1,1]) {
        let base=[s*.78,1.27,-.7];
        for(let i=0;i<4;i++) {
          const end=[s*(.87+.13*i),1.62+i*.244,-.74+i*.094];
          p.rod(0xb27c49,base,end,.079-i*.015,.059-i*.015);
          if(i<3) {
            const tine=[end[0]+s*.182,end[1]+.24,end[2]-.127];
            p.rod(0xd1a264,end,tine,.05,.012);
            p.ball([green,gold,red][i],...tine,.044);
          }
          base=end;
        }
      }
    } else {
      p.ball(red,0,.48,0,.22,.24,.32);
      for(const z of [-.18,.18]) p.ball(green,0,.48,z,.213,.23,.072);
      for(const s of [-1,1]) for(let j=-1;j<=1;j++) {
        p.box(white,s*.218,.49,j*.072,.015,.032,.032,0);
        p.ball(gold,s*.206,.56,j*.072,.02);
      }
    }
    decor=p.finish(root);
    decor.name='winter-outfit';
  }
  if(decor) decor.visible=active;
}
