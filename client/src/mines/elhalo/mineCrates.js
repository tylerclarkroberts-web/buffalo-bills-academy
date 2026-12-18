import * as T from 'three';
import { CRACK, MINE_CRATES, terrain, rng } from '../../../../server/elhalo/map.js';
import { finish, townGeometry } from './townSurfaces.js';

// One breakable barricade. Stagger the courses but keep both faces within
// the shared collision volume, including the iron straps and crossed braces.
export function mineCrates(scene,paint,walls,detailed,reduceMotion,sign) {
  const {x0,x1,y0,y1,z0,z1}=MINE_CRATES;
  const stack=new T.Group(), parts=[], random=rng(1928);
  const iron=[.088,.072,.056], pine=[.49,.27,.116], rust=[.26,.112,.046];
  const shade=(c,k)=>c.map(v=>v*k);
  function piece(g,c,f=finish.beam) {
    const p=paint(g,c);
    p.userData.finish=f;
    parts.push(p);
  }
  const mark=sign(['DINAMITA'],.766,.167,{bg:'#82251a',fg:'#ffe2ad',font:'bold 44px monospace'});
  const boards=[y0,y0+1.33,y0+2.39,y1];
  for(let row=0;row<3;row++) {
    const columns=row===1 ? [0,.47,1] : row===0 ? [0,.32,.7,1] : [0,.36,.67,1];
    for(let i=1;i<columns.length;i++) {
      const z=z0+(z1-z0)*(columns[i]+columns[i-1])/2;
      const w=(z1-z0)*(columns[i]-columns[i-1])-.014;
      const h=boards[row+1]-boards[row]-.009, y=boards[row]+h/2;
      const recess=.064*random(), depth=(x1-x0)/2-recess/2;
      const x=(x0+x1)/2-recess/2;
      const trim=shade(pine,.74+random()*.49), timber=shade(trim,.52);
      piece(new T.BoxGeometry(depth*2-.25,h-.045,w-.023).translate(x,y,z),shade(timber,.36));
      for (const side of [-1,1]) {
        const face=(u,v,d,a,b,t,c,angle=0,finishKind=finish.beam)=>{
          const g=new T.BoxGeometry(t,b,a).rotateX(angle).translate(x+side*(depth+d),y+v,z+u);
          piece(g,c,finishKind);
        };
        for(let j=0;j<6;j++)
          face(0,(j-2.5)*h/6,-.118,w-.04,h/6-.008,.055,shade(timber,.73+.52*random()));
        for(const edge of [-1,1]) {
          face(0,edge*(h/2-.06),-.069,w,.12,.091,trim);
          face(edge*(w/2-.068),0,-.068,.124,h-.24,.086,trim,0,finish.boards);
          for(const end of [-1,1]) {
            const u=edge*(w/2-.067), v=end*(h/2-.106);
            face(u,v,-.023,.13,.18,.026,random()<.65?iron:rust,0,finish.enamel);
            piece(new T.CylinderGeometry(.018,.018,.018,6).rotateZ(Math.PI/2)
              .translate(x+side*(depth-.009),y+v,z+u),[.41,.32,.224],finish.enamel);
          }
        }
        const angle=Math.atan2(w-.26,h-.24);
        for(const dir of [-1,1]) face(0,0,dir<0?-.082:-.043,.095,Math.hypot(w-.26,h-.24),.041,
          shade(trim,dir<0?.72:1),angle*dir);
        if ((row===1 && i===1) || (row===2 && i===3) || (row===0 && i===2)) {
          face(0,0,-.019,.807,.213,.027,iron,0,finish.enamel);
          const label=mark.clone();
          label.rotation.y=side*Math.PI/2;
          label.position.set(x+side*depth,y,z);
          stack.add(label);
        }
      }
    }
  }
  const mesh=new T.Mesh(townGeometry(parts,detailed),walls);
  mesh.castShadow=mesh.receiveShadow=true;
  stack.add(mesh);
  scene.add(stack);

  // Boards fly toward both approaches and settle off the rails. A player
  // joining after the explosion sees the wreckage already on the ground.
  const chips=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial(),26);
  chips.frustumCulled=false;
  chips.visible=false;
  scene.add(chips);
  const pose=new T.Object3D();
  const debris=Array.from({length:chips.count},(_,i)=>{
    const inside=i%2===0, side=i%4<2?1:-1;
    const x=inside?x0-.6-random()*3:x1+.7+random()*2.3;
    const z=CRACK.z+side*(inside?.96+.28*random():1.15+.98*random());
    chips.setColorAt(i,new T.Color(...(i%5 ? shade(pine,.45+random()*.53) : iron)));
    return {x,z,y:(inside?CRACK.y:terrain(x,z))+.043, start:y0+.6+random()*2.15,
      duration:.52+.36*random(),angle:random()*Math.PI, length:.16+random()*.43};
  });
  let age=1, open;
  function scatter() {
    debris.forEach((b,i)=>{
      const t=Math.min(1,age/b.duration);
      pose.position.set(T.MathUtils.lerp((x0+x1)/2,b.x,t),T.MathUtils.lerp(b.start,b.y,t)+4.9*b.duration**2*t*(1-t),
        T.MathUtils.lerp(CRACK.z,b.z,t));
      pose.rotation.set((1-t)*7,b.angle*t,(1-t)*b.angle*4);
      pose.scale.set(b.length,.045,.088);
      pose.updateMatrix();
      chips.setMatrixAt(i,pose.matrix);
    });
    chips.instanceMatrix.needsUpdate=true;
  }
  return {
    set(broken) {
      if(open===broken) return;
      stack.visible=!broken;
      chips.visible=broken;
      age=broken && open===false && !reduceMotion ? 0 : 1;
      if(broken) scatter();
      open=broken;
    },
    tick(dt) {
      if(!open || age>=1) return;
      age+=dt;
      scatter();
    },
  };
}
