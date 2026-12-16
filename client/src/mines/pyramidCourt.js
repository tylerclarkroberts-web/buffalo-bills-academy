// The old survey road, the clock house and its two side galleries. Build all
// the masonry together so the stairs, tiles, chains and ribs batch by paint.
import * as T from 'three';
import { Facets, randomStream } from '../valley/facets.js';
import { stairs, pressDoor, furnaceDoor, passage, dieZ } from './pyramidRoute.js';

const { sin, cos, PI } = Math;
const tau = PI * 2;
const black = 0x1c1529, soot = 0x30273a, slate = 0x524457;
const iron = 0x55323d, bronze = 0x935130, brass = 0xdf9345, gold = 0xffce69;
const jade = 0x13646a, sea = 0x2ba899, mint = 0x85ffe2, red = 0x862037;
const sand = [0x976451,0xbc8563,0x8e635c,0xb88266,0xa26d53,0xb87852];
const rock = [0x463851,0x48384a,0x362a42,0x5e4456,0x3a2d48];

function bake(root, f, lit = false, cast = true) {
  const Paint = lit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
  const obj = new T.Mesh(f.geometry(),new Paint({ vertexColors:true, side:T.DoubleSide }));
  obj.castShadow = !lit && cast;
  obj.receiveShadow = !lit;
  root.add(obj);
  return obj;
}

function post(f,x,y,z,r,h,c,r2=r,n=8) {
  f.rod([x,y,z],[x,y+h,z],r,r2,c,n);
}

function coin(f,x,y,z,r,c) {
  f.rod([x,y,z-.053],[x,y,z],r,r*.91,c,16);
}

function mark(f,x,y,z,size,c) {
  for (const side of [-1,1]) {
    f.box(x-.41*size,y,z,.095*size,.746*size,.056,c,side*.51);
  }
  for (let i=0;i<3;i++) f.box(x+(.093+.216*i)*size,y,z,.101*size,.68*size,.057,c);
}

// A sun-bearing scarab above the opening, hammered out of alternating bands.
function wings(f,lit,x,y,z,k) {
  const box = (u,v,w,h,c,a=0,d=0) => f.box(x+k*u,y+k*v,z+k*d,k*w,k*h,.117*k,c,a);
  for (const s of [-1,1]) {
    for (let i=0;i<7;i++) {
      const a = .52+i*.255, b = -.064+.049*i;
      box(s*a,b,.246,.91-i*.069,bronze,-s*.36);
      box(s*a,b,.217,.74-i*.06,i%2 ? jade : sea,-s*.36,.065);
      box(s*a,b-.284+i*.026,.178,.082,gold,-s*.36,.143);
    }
    box(s*1.35,.359,2.06,.177,brass,s*.128,.119);
    box(s*1.39,.46,2.123,.071,gold,s*.128,.162);
    f.oval(x+s*.142*k,y,z+.253*k,.205*k,.42*k,.166*k,jade,9,5);
    f.rod([x+s*.11*k,y+.16*k,z+.19*k],[x+s*.349*k,y+.58*k,z+.222*k],.048*k,.044*k,gold);
  }
  box(0,0,.043,.69,gold,0,.423);
  coin(f,x,y+.23*k,z+.409*k,.24*k,brass);
  coin(f,x,y+.623*k,z+.195*k,.32*k,gold);
  coin(lit,x,y+.619*k,z+.235*k,.237*k,0xff9d34);
}

function lamp(f,lit,lights,x,y,z) {
  post(f,x,y-1.41,z,.413,.23,black,.38);
  post(f,x,y-1.18,z,.23,.95,bronze,.145);
  for (let j=0;j<3;j++) post(f,x,y-1.09+j*.326,z,.259-.024*j,.056,gold);
  post(f,x,y-.37,z,.126,.308,brass,.374,10);
  post(f,x,y-.105,z,.396,.11,iron,.38,10);
  post(lit,x,y-.041,z,.344,.07,0xffad47,.268,10);
  lights.push([x,y,z]);
}

function cliff(f,lit,rand,x,z,r) {
  const a = rand()*4;
  const shade = rock[Math.floor(rand()*rock.length)];
  f.rod([x,-6,z],[x+sin(a),20,z+cos(a)],r,r*.83,shade,6);
  post(f,x,19.9,z,r*.9,12,slate,r*1.34,7);
  post(f,x*.87,30,z*.89,r*.63,-6-rand()*7,shade,.07,6);
  post(f,x*.78,-5,z*.86,r*.63,4+rand()*8,shade,.13,7);
  if (rand() > .46) {
    const h=1.22+rand()*2.29;
    for (const s of [-1,0,1]) {
      const X = x*.641+.41*s, Z = z*.718;
      f.rod([X,-3,Z],[X+s*.62,h,Z],.51,.3,jade,5);
      f.rod([X+s*.62,h,Z],[X+s*.77,h+.49,Z],.3,0,sea,5);
      lit.rod([X+s*.52,h-.32,Z+.21],[X+s*.77,h+.49,Z],.067,.004,mint,4);
    }
  }
}

function cavern(scene,rand) {
  const f = new Facets(), lit = new Facets();
  f.box(0,31,-8,108,1.2,115,black);
  for (let i=0;i<58;i++) {
    const a=i*tau/58, r=42+rand()*3;
    cliff(f,lit,rand,r*sin(a),r*cos(a)-6,4.5+rand()*1.5);
    if (i%3===0) {
      const x = 29*sin(a), z = 34*cos(a)-5;
      post(f,x,31,z,1.91,-5-rand()*11,black,.03,6);
    }
  }
  for (const s of [-1,1]) {
    // Copper pours into the lake between the basalt pipes.
    for (const z of [-8,5,17,28]) {
      const x = (21+rand()*4)*s, h = 5+rand()*11;
      post(f,x,-4,z,3.46,h+4,soot,2.82,7);
      for (let j=-2;j<=2;j++) {
        const dx = x-s*(2.84+.05*j);
        const zz = z+j*.242;
        lit.rod([dx,h,zz],[dx-1.1*s,-4,zz+.195],.137,.193,j===0 ? 0xffb435 : j%2 ? 0xff6418 : 0xcb3616,5);
      }
    }
    for (let j=0;j<9;j++) {
      const x = s*(8+rand()*10), z=15.8+rand()*10;
      const h = 3.2+rand()*2.1;
      post(f,x,-4,z,1.3,h,soot,.2,6);
      f.rod([x,-4,z],[x+1.36*s,h-3.48,z+1.1],1,.16,slate,6);
    }
  }
  bake(scene,f,false,false);
  bake(scene,lit,true);
}

function exterior(scene,rand,lights) {
  const f=new Facets(), lit=new Facets(), rockwork=new Facets();
  const stone = () => sand[Math.floor(rand()*sand.length)];
  // Stepped pyramid, recessed behind the ramp. The upper courses bridge
  // across the galleries. There is no solid face across the doorway.
  for (let j=0;j<17;j++) {
    const edge = 17.8-.924*j, z = -13+edge;
    for (const s of [-1,1]) {
      const gap = j<5 ? 2.92 : j<10 ? 6.16 : 0;
      const w = edge-gap;
      const x=s*(gap+w/2);
      rockwork.box(x,j+.49,-13,w,.995,2*edge,iron);
      const n=Math.ceil(w/1.77);
      for (let i=0;i<n;i++) {
        const cx = s*(gap+(i+.5)*w/n);
        rockwork.box(cx,j+.44,z,w/n-.021,.862,.188,stone());
        if ((i+j)%3===0) f.box(cx,j+.44,z+.105,.181,.181,.074,bronze,PI/4);
      }
      for (const [h,d,c] of [[.831,.13,bronze],[.943,.095,j%4===0?gold:brass]]) {
        f.box(x,j+h,z,w,d,.276,c);
        f.box(s*edge,j+h,-13,.276,d,edge*2,c);
      }
      if (j>=5 && j<10) {
        // Continue the stepped silhouette up to the gate posts. Leave
        // room behind this course for the two passages around the clock.
        f.box(s*4.38,j+.49,(z-5.356)/2,3.55,.995,z+5.356,iron);
        for (let i=0;i<3;i++) f.box(s*(6.16-(i+.5)*1.18),j+.44,z,1.159,.862,.188,stone());
        f.box(s*4.38,j+.92,z,3.548,.155,.236,j%2 ? bronze : brass);
      }
    }
  }
  for (const [y,w,c] of [[17,5.43,brass],[17.23,5.15,jade],[17.47,4.86,gold]]) f.box(0,y,-13,w,.241,w,c);
  post(f,0,17.53,-13,2.04,1.296,brass,1.413,8);
  post(f,0,18.82,-13,1.54,1.66,jade,.14,4);
  post(lit,0,20.46,-13,.273,.69,gold,.012,4);

  // The survey lift hangs just behind the player. Its iron grating
  // looks back onto the copper falls through the cage.
  f.box(0,-.16,26.58,5.99,.321,2.64,soot);
  f.box(0,4.13,26.58,6.01,.416,2.69,black);
  for (const s of [-1,1]) {
    const x=s*2.626;
    for (const z of [25.536,27.465]) {
      f.box(x,2.03,z,.412,4.231,.425,bronze);
      f.box(x,17.21,z,.111,26.218,.171,iron);
      for (const y of [.222,2.98,3.69]) f.box(x,y,z,.49,.199,.49,brass);
    }
    f.box(x,2.32,25.273,.425,.882,.129,soot);
    lit.box(x,2.32,25.195,.214,.599,.037,0xff5634);
    for (const h of [1.037,2.86]) f.box(x,h,26.48,.206,.169,2.259,iron);
    for (let j=0;j<4;j++) f.box((.444+.569*j)*s,3.471,25.385,.311,.557,.075,brass,-s*.512);
  }
  for (let i=-9;i<=9;i++) f.box(i*.26,1.61,25.623,.09,3.243,.13,slate);
  for (const h of [.166,1.124,3.906]) f.box(0,h,25.498,5.013,.177,.204,iron);
  f.box(0,3.481,25.637,5.071,.822,.417,black);

  // Between the lift and the outer court a bridge spans the open lake.
  f.box(0,-.72,19.68,6.79,1.397,11.36,black);
  f.box(0,-2.28,9.78,24.2,4.443,10.467,iron);
  for (let j=0;j<21;j++) {
    const z=24.85-.967*j;
    const n=z>15?2:8;
    for(let k=-n;k<=n;k++) f.box(1.401*k,-.111,z,1.393,.222,.951,rock[Math.floor(rand()*rock.length)]);
  }
  for (const s of [-1,1]) {
    for (let j=0;j<5;j++) {
      const z=15.04+2.49*j;
      post(f,s*3.29,-3.71,z,.406,4.52,iron,.18);
      post(f,s*3.29,.737,z,.214,.166,brass);
      if(j===4) break;
      for (let i=0;i<6;i++) {
        const v = k => [s*3.29,.794-.24*sin(k*PI/6),z+2.49*k/6];
        f.rod(v(i),v(i+1),.036,.036,bronze);
      }
    }
    for(const z of [9.29,14.57,21.55]) lamp(f,lit,lights,s*3.06,1.402,z);
    for(let i=0;i<8;i++) {
      const x=s*(3.58+i*1.078);
      post(f,x,-3.78,14.973,.33,3.86,bronze,.28);
      f.box(x,.091,14.945,.831,.168,.216,brass);
    }
    // Pair of tall inventory obelisks. Each has a glass tally window.
    const x=s*8.13, z=10.9;
    for(const [y,w,c] of [[.15,2.17,iron],[.445,1.882,brass],[.745,1.697,jade]]) f.box(x,y,z,w,.305,w,c);
    post(f,x,.89,z,1.06,5.37,black,.643,4);
    f.box(x,3.486,z+.534,.556,4.79,.294,bronze);
    f.box(x,3.486,z+.692,.432,4.68,.063,black);
    for (let j=0;j<8;j++) {
      const y=1.55+j*.563;
      if (j%2) lit.box(x,y,z+.741,.15,.15,.034,mint,PI/4);
      else for(const k of [-1,1]) f.box(x+.081*k,y,z+.744,.084,.289,.064,gold,k*.677);
    }
    post(f,x,6.25,z,.76,.27,brass,.738,4);
    post(f,x,6.51,z,.717,1.51,jade,.06,4);
    post(lit,x,7.847,z,.149,.329,mint,.014,4);
    for (const [a,b,c] of [[.91,.138,brass],[1.042,.043,gold],[2.65,.051,brass]]) f.box(s*a,.014,16.607,b,.025,17.25,c);
  }
  f.box(0,.011,16.61,1.72,.019,17.25,red);
  for(let j=0;j<8;j++) for(const s of [-1,1]) f.box(.11*s,.023,9.07+j*2.106,.141,.018,.141,gold);

  // Thirty real treads. The walking surface uses the same incline with
  // continuous head height, so no full-screen jolt on every riser.
  const rise = stairs.rise/stairs.count, step = (stairs.start-stairs.end)/stairs.count;
  for (let i=0;i<stairs.count;i++) {
    const h = (i+1)*rise, z=stairs.start-step*(i+.5);
    f.box(0,h*.5,z,5.043,h,step+.005,stone());
    f.box(0,h-.061,z+step*.5,5.103,.052,.042,brass);
    f.box(0,h+.004,z,1.752,.017,step-.001,i%2 ? red : 0x9e2635);
    f.box(0,h-.082,z+step*.5+.032,1.75,rise,.026,red);
    for(const s of [-1,1]) {
      f.box(.916*s,h+.015,z,.107,.028,step+.013,gold);
      f.box(2.71*s,h/2+.224,z,.535,h+.467,step+.008,iron);
      f.box(2.71*s,h+.477,z,.565,.096,step+.017,brass);
      if(i%4===0) lit.box(2.71*s,h+.526,z,.199,.016,.136,mint);
    }
  }
  // Inner lintel is visible from halfway up the stair. Gilded slates
  // retract into the beam as the player reaches the top landing.
  for(const s of [-1,1]) {
    f.box(s*2.699,7.62,-1.39,1.476,4.53,1.17,soot);
    for (const [x,w,c] of [[1.921,.162,brass],[2.12,.141,jade],[2.69,.518,bronze],[3.067,.103,gold]]) {
      f.box(s*x,7.64,-.753,w,4.37,.249,c);
    }
    for(let j=0;j<8;j++) f.box(2.671*s,5.81+j*.506,-.568,.245,.245,.156,j%2 ? sea : gold,PI/4);
  }
  for (const [h,w,d,c] of [[9.56,7.08,.167,gold],[9.998,6.89,.735,soot],[10.514,7.451,.286,jade],[10.711,7.678,.165,gold]]) {
    f.box(0,h,-1.078,w,d,1.155,c);
  }
  wings(f,lit,0,9.98,-.436,1.269);
  const gate = new Facets();
  gate.box(0,7.448,-1.158,3.88,4.097,.255,black);
  for (const s of [-1,1]) for(let j=0;j<5;j++) gate.box(s*(.189+.384*j),7.44,-1.003,.342,4.01,.089,j%2 ? jade : iron);
  for(const y of [5.768,7.49,9.122]) gate.box(0,y,-.91,3.775,.15,.168,brass);
  coin(gate,0,7.473,-.76,.898,gold);
  coin(gate,0,7.473,-.704,.793,black);
  mark(gate,0,7.47,-.651,.996,gold);
  bake(scene,rockwork,false,false);
  bake(scene,f);
  bake(scene,lit,true);
  return bake(scene,gate);
}

function arrows(f,x,z,heading) {
  // Slanted chevrons, painted along the direction of the visible route.
  for (const s of [-1,1]) {
    const a = [x+.28*sin(heading),5.435,z-.28*cos(heading)];
    const b = [x-.116*sin(heading)+s*.433*cos(heading),5.435,z+.116*cos(heading)+s*.433*sin(heading)];
    f.rod(a,b,.049,.049,gold,4);
  }
}

function timecard(scene) {
  const canvas=document.createElement('canvas');
  canvas.width=768;
  canvas.height=144;
  const c=canvas.getContext('2d');
  c.fillStyle='#170f1a';
  c.fillRect(0,0,768,144);
  c.strokeStyle='#a66c37';
  c.lineWidth=5;
  c.strokeRect(6,6,756,132);
  c.fillStyle='#ffe49a';
  c.font='bold 100px monospace';
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillText('TIME PRESS',384,79);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(3.439,.644),new T.MeshBasicMaterial({map}));
  sign.position.set(0,8.316,pressDoor+.246);
  scene.add(sign);
}

function gallery(scene,rand,lights) {
  const f=new Facets(), lit=new Facets(), hand=new Facets();
  f.box(0,4.94,-11.325,12.14,.9,20.844,soot);
  for (let j=0;j<20;j++) {
    const z=-1.516-j*1.034;
    for (let k=-5;k<=5;k++) {
      f.box(k*1.08,5.346,z,1.063,.108,1.019,rock[Math.floor(rand()*rock.length)]);
    }
  }
  f.box(0,9.94,-13.15,12.322,.302,17.696,soot);
  f.box(0,9.94,-2.784,5.256,.302,3.063,soot);
  for (const s of [-1,1]) {
    for (const z of [-3.18,-19.432]) {
      f.box(s*2.095,7.559,z,.373,4.453,4.78,iron);
      for (let j=0;j<5;j++) {
        const bz=z-1.89+j*.947;
        f.box(s*1.936,7.557,bz,.124,3.997,.878,j%2 ? soot:black);
        if (j%2) {
          f.box(s*1.853,7.544,bz,.136,3.674,.161,bronze);
          lit.box(s*1.767,7.577,bz,.039,2.58,.061,mint);
        } else f.box(s*1.871,7.611,bz,.152,1.534,.347,jade);
      }
      for (const h of [5.64,6.118,9.071,9.355]) f.box(s*1.859,h,z,.134,.062,4.68,brass);
      const [from,to] = z < -10 ? [-21.54,-16.014] : [-6.355,-1.002];
      f.box(s*.861,5.411,(from+to)/2,.052,.018,to-from,brass);
      if (s === 1) f.box(0,5.409,(from+to)/2,1.65,.018,to-from,red);
    }
    for (const z of [-5.17,-17.301]) f.box(s*3.937,7.61,z,4.181,4.43,.481,iron);
    const x=s*5.991;
    f.box(x,7.62,-11.22,.47,4.38,12.592,black);
    for (const bz of [-7.61,-11.07,-14.53]) {
      const cx=5.29*s;
      post(f,cx,5.4,bz,.53,4.28,jade,.414,10);
      for (const h of [5.477,5.769,8.931,9.424]) post(f,cx,h,bz,.602,.173,brass);
      for (let i=0;i<6;i++) {
        const a = i*PI/5;
        post(f,cx-.451*s*sin(a),5.828,bz+.451*cos(a),.046,3.218,bronze, .045,6);
      }
      for (const edge of [-1,1]) {
        const hx=cx-.374*s, hz=bz+.237*edge;
        lit.box(hx,7.592,hz,.11,1.99,.058,mint);
      }
      // Slots of brass punch cards left in the timekeeper's gallery.
      for (let j=0;j<2;j++) {
        const z = bz+(j?1:-1)*.995;
        f.box(x-.276*s,7.661,z,.187,2.68,.881,bronze);
        for(let m=0;m<7;m++) {
          const h=6.592+m*.349;
          f.box(x-.397*s,h,z,.106,.298,.741,soot);
          if (rand()>.31) f.box(x-.474*s,h,z,.093,.218,.317,rand()>.5?0xf0c68c:brass);
        }
      }
    }
    // A central instrument divides the room into two accessible routes.
    f.box(s*1.586,7.58,-11.03,.252,4.406,4.458,iron);
    for(const z of [-9.25,-11.03,-12.81]) {
      f.box(s*1.698,7.557,z,.153,4.312,1.526,black);
      f.box(s*1.752,7.557,z,.109,3.906,1.276,jade);
      for(const k of [-1,1]) f.box(s*1.819,7.561,z+k*.436,.074,3.17,.075,brass);
    }
    for (const z of [-8.929,-13.115]) {
      post(f,s*1.381,5.42,z,.182,4.253,brass);
      for(const y of [5.57,5.98,8.93,9.26]) post(f,s*1.381,y,z,.246,.149,bronze);
    }
    // Chasing inlay leads through either gallery, rejoining opposite.
    for (const z of [-6.973,-15.398]) {
      f.box(s*1.732,5.411,z,3.508,.019,1.237,red);
      for(const k of [-1,1]) f.box(s*1.692,5.424,z+k*.664,3.381,.024,.06,brass);
    }
    f.box(s*3.429,5.412,-11.178,1.284,.019,9.682,red);
    for (const u of [-1,1]) f.box(s*(3.429+.696*u),5.418,-11.178,.063,.019,9.733,brass);
    for(const z of [-8.61,-11.178,-13.737]) arrows(f,3.42*s,z,0);
    arrows(f,1.839*s,-6.94,s*PI/2);
    arrows(f,1.839*s,-15.398,-s*PI/2);
    for(const z of [-5.813,-16.63]) lamp(f,lit,lights,s*2.436,6.801,z);
  }
  for (const z of [-1.718,-4.04,-5.361,-8.918,-11.07,-13.161,-17.193,-20.127]) {
    const w=z< -5.22 && z> -17.28 ? 11.92:4.013;
    f.box(0,9.501,z,w,.442,.289,bronze);
    f.box(0,9.243,z,w,.079,.384,brass);
  }
  for (const z of [-2.894,-4.623,-18.35,-19.864]) arrows(f,0,z,0);
  f.box(0,7.625,-11.048,3.09,4.53,4.159,black);
  for (const z of [-8.929,-13.184]) {
    for (const h of [5.484,6.06,8.773,9.19]) f.box(0,h,z,3.325,.176,.224,brass);
    f.box(0,7.45,z,2.288,2.46,.237,jade);
  }
  for (const [z,r,c] of [[-8.73,1.153,brass],[-8.676,1.034,black],[-8.62,.941,bronze],[-8.56,.859,soot]]) coin(f,0,7.433,z,r,c);
  for(let i=0;i<13;i++) {
    const a=tau*i/13;
    lit.box(.723*sin(a),7.433+.723*cos(a),-8.49,.074,.174,.048,i?gold:mint,-a);
  }
  // Flank the clock with a pair of chiseled wayfinding marks.
  for (const s of [-1,1]) {
    f.box(s*.614,5.847,-8.698,.984,.519,.19,black);
    for (const k of [-1,1]) {
      lit.rod([s*.864,5.85,-8.529],[s*.658,5.85+k*.143,-8.529],.044,.044,gold,5);
    }
    lit.box(.553*s,5.85,-8.529,.549,.079,.075,gold);
  }
  hand.box(0,.257,0,.083,.826,.054,gold);
  hand.box(-.179,0,.025,.59,.122,.065,0xff6951);
  coin(hand,0,0,.091,.118,gold);

  // The far side of the time press has the same jade and gold ribs.
  // This shutter rides up to let the player walk back into the gallery.
  const panel=new Facets();
  panel.box(0,7.598,pressDoor-.191,4.12,4.778,.358,bronze);
  for (let i=-3;i<=3;i++) {
    panel.box(.508*i,7.359,pressDoor,.484,3.946,.187,i%2 ? black:soot);
    panel.box(.508*i,7.42,pressDoor-.39,.464,4.03,.11,i%2 ? jade:iron);
  }
  for (const h of [5.666,7.807,8.805]) {
    panel.box(0,h,pressDoor+.113,3.78,.151,.16,gold);
    panel.box(0,h,pressDoor-.47,3.78,.126,.108,brass);
  }
  coin(panel,0,7.47,pressDoor-.518,.88,brass);
  coin(panel,0,7.47,pressDoor-.61,.787,black);
  mark(panel,0,7.47,pressDoor-.74,.94,gold);
  wings(panel,panel,0,6.808,pressDoor+.141,.671);
  const shutter=bake(scene,panel);
  shutter.name='TimePressShutter';
  timecard(scene);
  bake(scene,f);
  bake(scene,lit,true);
  const dial = bake(scene,hand,true);
  dial.position.set(0,7.433,-8.466);
  return {dial,shutter};
}

export function buildPyramid(scene) {
  const rand = randomStream(19940713), lights=[];
  const court=new T.Group();
  scene.add(court);
  cavern(court,rand);
  const gate = exterior(court,rand,lights);
  return { court,gate,lights,...gallery(scene,rand,lights) };
}

// Old stone underfoot. The work site lies beyond the locked gate.
function flagstones(f, lit, rand) {
  for (const side of [-1,1]) {
    for (const z of [16.2, 24.8, 30.6]) {
      f.box(1.77*side,3.33,z,.69,.11,2.71,black);
      lit.box(1.77*side,3.268,z,.309,.037,2.375,0xffdfaa);
    }
  }
  for(let j=0;j<22;j++) {
    for(let i=-2;i<=2;i++) {
      const z=11.95+j*1.28;
      f.box(i*1.021,.021,z,1.009,.03,1.258,rock[Math.floor(rand()*rock.length)]);
      if(Math.abs(i)===2) f.box(i*1.104,.031,z,.69,.02,1.258,soot);
    }
  }
  for(let j=0;j<180;j++) {
    const x=(rand()-.5)*4.51, z=12+rand()*20;
    f.box(x,.065,z,.018+rand()*.06,.021,.046,j%2 ? slate : iron,rand()*2);
  }
}

// Cinematic dollies need the camera side of the ritual stage open. Close it
// only while walking, with a matching exit and a ring of broken columns.
export function chamberBack(scene) {
  const back = new T.Group();
  const f = new Facets(), lit = new Facets(), rand=randomStream(1313);
  for (let i=0;i<=34;i++) {
    const a=(i-17)*PI/25, x=9.35*sin(a), z=3.6+9.35*cos(a);
    if (Math.abs(a)<.391) continue;
    const r=.87+rand()*.63;
    post(f,x,-.62,z,r,9.662,rock[i%5],1.531,7);
    post(f,x,8.953,z,1.486,-rand()*3.96,black,.095,5);
    if (i%3) post(f,x*.92,-.4,3.6+(z-3.6)*.92,.257,.53+rand()*2.09,bronze,.052,5);
  }
  f.box(0,9.25,4,23.1,.64,21.736,black);
  // The corridor extends behind the chamber. A real opening between the
  // two jambs lets the player turn around and look back down its length.
  f.box(0,6.227,11.54,10.2,4.11,.41,soot);
  const end=passage, mid=(end+furnaceDoor)/2, length=end-furnaceDoor;
  for (const side of [-1,1]) f.box(side*2.51,1.91,end,1.32,4.46,.44,iron);
  f.box(0,4.236,mid,5.62,.44,length,soot);
  f.box(0,-.092,mid,5.62,.25,length+3.19,slate);
  for(const s of [-1,1]) {
    f.box(s*3.193,2.02,11.54,3.42,4.35,.41,soot);
    f.box(s*2.705,2,mid,.291,4.46,length,black);
    for(let i=0;i<8;i++) {
      const z=furnaceDoor+.74+3.42*i;
      f.box(s*2.46,2,z,.398,4.19,.346,bronze);
      for(let j=0;j<5;j++) f.box(s*2.59,.37+j*.78,z+1.71,.273,.768,3.31,j%2 ? soot : 0x382739);
      f.box(s*2.414,.4,z+1.71,.149,.163,3.33,iron);
      for(const h of [.55,3.44]) f.box(s*2.386,h,z+1.71,.132,.049,3.33,brass);
      f.box(s*2.483,1.93,z+1.71,.087,1.84,.716,bronze);
      f.box(s*2.461,1.93,z+1.71,.117,1.71,.62,iron);
      for(const h of [.32,.62,3.52,3.81]) f.box(s*2.41,h,z,.522,.098,.501,brass);
      f.box(s*2.39,1.96,z,.357,2.59,.185,jade);
      f.box(1.29*s,3.786,z,2.59,.241,.324,iron);
      lit.box(2.199*s,2.094,z,.046,1.3,.067,i%2 ? 0xffb352 : 0x47a49d);
      f.rod([s*2.011,3.56,z],[s*2.011,3.56,z+3.42],.08,.08,bronze);
    }
    f.box(1.287*s,.047,mid,.043,.019,length,brass);
  }
  flagstones(f,lit,rand);
  // Leave a hot seam around the struck pressure plate.
  const stamp = dieZ;
  post(f,0,3.553,stamp,.322,.413,brass);
  post(f,0,3.639,stamp,.376,.262,iron);
  post(f,0,3.904,stamp,.481,.122,bronze);
  f.box(0,.043,stamp,1.78,.049,1.78,bronze);
  f.box(0,.069,stamp,1.68,.021,1.68,soot);
  for (const s of [-1,1]) {
    lit.box(s*.85,.081,stamp,.046,.023,1.74,0xff6828);
    lit.box(0,.081,stamp+s*.85,1.74,.023,.046,0xff6828);
    f.box(s*2.19,2,end-.58,.538,4.02,.743,jade);
    for (const y of [.24,.58,3.37,3.79]) f.box(s*2.19,y,end-.58,.635,.16,.85,brass);
    lit.box(s*1.948,2.01,end-.976,.071,3.86,.065,mint);
    for (let i=0;i<5;i++) lit.box(s*2.199,.934+.526*i,end-.956,.142,.142,.063,gold,PI/4);
  }
  f.box(0,3.873,end-.85,4.89,.295,.411,bronze);
  lit.box(0,3.732,end-1.073,3.961,.061,.08,gold);
  const lamp = new T.PointLight(0xffad68,14,6);
  lamp.position.set(1.14,2.16,stamp-1.78);
  back.add(lamp);
  for(const s of [-1,1]) {
    for(const h of [.173,.477,4.052,4.633]) f.box(1.931*s,h,11.189,.889,.249,.889,brass);
    post(f,1.93*s,.19,11.22,.368,4.471,bronze);
    lit.box(s*1.504,2.185,11.093,.051,3.914,.133,0xff9744);
  }
  const leaves = [-1,1].map(side=>{
    const panel = new Facets();
    panel.box(side*.75,2.088,furnaceDoor,1.5,4.174,.207,black);
    for(let k=0;k<5;k++) panel.box(side*(.15+k*.3),2.079,furnaceDoor,.284,4.193,.286,k%2 ? bronze : iron);
    for(const y of [.32,1.02,2.921,3.681]) {
      panel.box(.751*side,y,furnaceDoor,1.5,.15,.374,brass);
      for(let i=0;i<4;i++) coin(panel,side*(.19+.375*i),y,furnaceDoor+.215,.057,gold);
    }
    panel.box(1.31*side,1.97,furnaceDoor,.144,3.78,.424,jade);
    panel.box(.071*side,1.97,furnaceDoor,.076,3.83,.418,brass);
    coin(panel,.389*side,1.663,furnaceDoor+.21,.22,brass);
    coin(panel,.389*side,1.663,furnaceDoor+.267,.147,black);
    post(panel,.389*side,1.412,furnaceDoor+.331,.057,.51,gold);
    for(const y of [1.461,1.874]) {
      panel.box(.389*side,y,furnaceDoor+.258,.119,.092,.162,brass);
    }
    for(let j=0;j<3;j++) {
      panel.box(.775*side,2.49-j*.19,furnaceDoor+.16,.709,.073,.045,brass,-side*.47);
    }
    return bake(back,panel);
  });
  f.box(0,3.716,furnaceDoor+.35,3.061,.738,.196,soot);
  f.box(0,3.304,furnaceDoor+.38,3.072,.094,.276,brass);
  wings(f,lit,0,3.63,furnaceDoor+.464,.551);
  f.box(0,4.436,11.208,4.769,.436,.591,brass);
  f.box(0,5.181,11.337,4.271,.971,.447,black);
  mark(lit,0,5.18,11.076,.947,gold);
  bake(back,f);
  bake(back,lit,true);
  back.visible=false;
  scene.add(back);
  function deploy(press) {
    press.rotation.y=PI;
    press.position.set(0,.08,stamp);
    back.add(press);
  }
  return {back,leaves,deploy};
}
