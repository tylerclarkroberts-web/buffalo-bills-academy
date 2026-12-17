// La Abuela. One revolving cluster for both views, with the tip at local -Z.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MINIGUN } from '../../../../server/elhalo/map.js';

const black = [.035,.039,.043], iron = [.105,.13,.14], steel = [.32,.36,.37];
const enamel = [.12,.29,.26], brass = [.85,.47,.15], lace = [1,.74,.79];
const tube = (r,len,n=12) => new T.CylinderGeometry(r,r,len,n).rotateX(Math.PI/2);

export function rotaryBarrels(paint) {
  const parts = [paint(tube(.031,.9).translate(0,0,-.45),iron)];
  for (const [z,r,h] of [[-.07,.14,.14],[-.38,.123,.042],[-.87,.124,.083]]) {
    parts.push(paint(tube(r,h,18).translate(0,0,z),iron),
      paint(tube(r+.003,.012,18).translate(0,0,z-h*.27),brass));
  }
  for (let i=0;i<6;i++) {
    const a = i*Math.PI/3, x = .083*Math.cos(a), y = .083*Math.sin(a);
    parts.push(paint(tube(.026,.936,8).translate(x,y,-.492),steel),
      paint(tube(.032,.076,10).translate(x,y,-.959),iron),
      paint(tube(.022,.008,10).translate(x,y,-.996),black));
  }
  return mergeGeometries(parts);
}

export function buildAbuela(paint, mat, nameplate) {
  const abuela = new T.Group();
  abuela.position.set(MINIGUN.x, MINIGUN.y+MINIGUN.pivot, MINIGUN.z);
  // The three feet stay on the crest while the receiver pans and pitches.
  const legs = [];
  const rise = MINIGUN.pivot-.4, run = .53, length = Math.hypot(rise,run);
  for (let i=0;i<3;i++) {
    const yaw = MINIGUN.yaw + Math.PI + i*Math.PI*2/3;
    const foot = new T.BoxGeometry(.18,.08,.32).translate(0,.04-MINIGUN.pivot,.65);
    legs.push(paint(foot.rotateY(yaw),iron));
    function strut(t,h,w,color) {
      const g = new T.BoxGeometry(w,length*h,w).rotateX(-Math.atan2(run,rise));
      legs.push(paint(g.translate(0,-.34-rise*t,.12+run*t).rotateY(yaw),color));
    }
    strut(.5,1,.087,steel);
    strut(.81,.33,.122,enamel);
    strut(.65,.036,.129,brass);
    strut(.116,.23,.129,iron);
  }
  legs.push(paint(new T.CylinderGeometry(.23,.18,.17,16).translate(0,-.32,0),iron),
    paint(new T.CylinderGeometry(.148,.148,.16,16).translate(0,-.19,0),steel));
  abuela.add(new T.Mesh(mergeGeometries(legs),mat));
  const parts = [];
  const box = (w,h,d,x,y,z,c) => parts.push(paint(
    new RoundedBoxGeometry(w,h,d,1,Math.min(.03,w*.2,h*.2,d*.2)).translate(x,y,z),c));
  box(.39,.34,.83,0,0,.015,iron);
  box(.43,.2,.69,0,.058,.046,enamel);
  box(.38,.046,.61,0,.18,.046,steel);
  box(.32,.08,.4,0,.193,.076,iron);
  parts.push(paint(tube(.18,.15,18).translate(0,0,-.397),iron),
    paint(tube(.187,.035,18).translate(0,0,-.443),brass));
  for (const s of [-1,1]) {
    box(.282,.56,.051,s*.33,.03,-.324,enamel);
    box(.267,.043,.06,s*.33,.296,-.324,steel);
    for(const y of [-.196,.238]) parts.push(paint(tube(.021,.067,8).translate(s*.415,y,-.324),brass));
    for(let i=0;i<3;i++) box(.124,.018,.062,s*.333,-.124+i*.044,-.324,iron);
    // Trunnions, slotted cooling jacket and wooden spade grips.
    parts.push(paint(tube(.109,.095).rotateY(Math.PI/2).translate(s*.231,0,0),steel),
      paint(tube(.065,.1,8).rotateY(Math.PI/2).translate(s*.243,0,0),brass));
    for (let i=0;i<4;i++) box(.018,.083,.029,s*.216,.08,-.244+i*.042,black);
    for (const y of [-.097,.097]) box(.081,.04,.22,s*.176,y,.492,steel);
    parts.push(paint(new T.CylinderGeometry(.035,.036,.17,10).translate(s*.176,0,.57),[.38,.17,.07]));
    box(.055,.18,.32,s*.24,-.19,0,iron);
    box(.055,.09,.065,s*.126,.243,-.05,enamel);
  }
  box(.09,.064,.07,0,.031,.462,[.78,.12,.065]);
  // Side hopper with a scalloped doily tucked under the feed belt.
  box(.32,.43,.46,-.46,-.12,.071,enamel);
  box(.348,.047,.484,-.46,.091,.071,iron);
  box(.28,.026,.37,-.465,.126,.071,lace);
  for (let i=0;i<7;i++) {
    parts.push(paint(new T.CylinderGeometry(.029,.029,.021,8).translate(-.6,.125,-.08+i*.05),lace));
    const x = -.51+i*.052, y = .166+.049*Math.sin(i*.58);
    parts.push(paint(tube(.023,.133,8).translate(x,y,.083),brass),
      paint(tube(.024,.036,8).translate(x,y,.064),iron),
      paint(new T.CylinderGeometry(.022,.006,.055,8).rotateX(Math.PI/2).translate(x,y,-.011),[.64,.25,.1]));
  }
  const abuelaGun = new T.Mesh(mergeGeometries(parts),mat);
  abuelaGun.rotation.set(0,MINIGUN.yaw,0,'YXZ');
  abuela.add(abuelaGun);
  const rotor = new T.Mesh(rotaryBarrels(paint),mat);
  rotor.scale.setScalar(1.15);
  rotor.position.z = -.415;
  abuelaGun.add(rotor);
  abuelaGun.userData.muzzle = new T.Vector3(0,0,rotor.position.z-rotor.scale.z);
  nameplate.position.set(0,.126,.437);
  abuelaGun.add(nameplate);
  return { abuela, abuelaGun, rotor };
}
