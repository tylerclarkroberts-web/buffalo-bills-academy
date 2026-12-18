// One tag per box, expanded only after merging. Untagged geometry retains
// its original painted finish (vegetation, signs, flags and the dam).
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const finish = { stucco:1, dado:2, boards:3, beam:4, tile:5, enamel:6 };

export function townGeometry(parts, detailed) {
  const geo=mergeGeometries(parts);
  if (!detailed) return geo;
  const data=new Float32Array(geo.attributes.position.count*3);
  let offset=0;
  for (const part of parts) {
    const p=part.attributes.position;
    if(part.userData.finish) {
      part.computeBoundingBox();
      const {min,max}=part.boundingBox;
      for(let i=0;i<p.count;i++) {
        const k=(offset+i)*3;
        data[k]=part.userData.finish;
        data[k+1]=p.getY(i)-min.y;
        data[k+2]=max.y-p.getY(i);
      }
    }
    offset+=p.count;
  }
  geo.setAttribute('surface',new T.BufferAttribute(data,3));
  return geo;
}

// Reuse the existing tiled plaster and concrete maps as wear and height
// fields. Keep the large patterns in metres across adjacent pieces.
export const surfaceShader = `
#ifdef TOWN_FINISH
  float kind=vSurface.x;
  if (kind>.5) {
    vec2 uv=guv;
    vec2 footprint=fwidth(uv);
    float detail=1.-smoothstep(.018,.085,max(footprint.x,footprint.y));
    vec3 grit=texture2D(tPour,uv*.68).rgb;
    float bottom=vSurface.y, topEdge=vSurface.z;
    if(kind<2.5) {
      float wash=texture2D(tGrain,uv*vec2(.16,.091)).g;
      float scar=wash*.46+grain.r*.24+grit.g*.30;
      float damp=1.-smoothstep(.0,.42,bottom+.35*(scar-.74));
      float reveal=1.-smoothstep(.615,.712,scar-.083*damp);
      vec2 courses=uv*vec2(1.87,4.15);
      courses.x+=.5*mod(floor(courses.y),2.);
      vec2 cell=fract(courses);
      vec2 seam=min(cell,1.-cell)*vec2(.535,.241);
      float brick=smoothstep(.002,.018,min(seam.x,seam.y)+.024*(grit.r-.73));
      float tone=fract(dot(floor(courses),vec2(.378,.719)));
      vec3 clay=mix(vec3(.32,.205,.133),vec3(.57,.234,.106)*(.68+.42*tone),brick);
      diffuseColor.rgb*=vec3(.88,.84,.79)+.22*wash+.12*(grit.g-.74);
      diffuseColor.rgb=mix(diffuseColor.rgb,clay,reveal*detail*.72);
      diffuseColor.rgb*=1.-.16*damp-.17*(1.-smoothstep(.0,.17,topEdge));
      if(kind>1.5 && gn.y<.5) {
        // Glazed four-petal tiles set into the top of the guardapolvo.
        float tileH=.245;
        vec2 panel=vec2(fract(uv.x/tileH)-.5,(topEdge-.16)/tileH);
        vec2 cell=abs(panel);
        float inside=1.-smoothstep(.465,.495,max(cell.x,cell.y));
        float petal=length((vec2(max(cell.x,cell.y),min(cell.x,cell.y))-vec2(.245,0.))*vec2(.72,1.25));
        float bloom=1.-smoothstep(.117,.148,petal);
        vec3 glaze=mix(vec3(.027,.137,.216),vec3(.91,.773,.456),bloom);
        glaze=mix(glaze,vec3(.89,.326,.029),1.-smoothstep(.085,.117,length(cell)));
        glaze=mix(glaze,vec3(.042,.46,.442),smoothstep(.56,.71,cell.x+cell.y));
        float strip=1.-smoothstep(.55,.65,cell.y);
        vec3 band=mix(vec3(.44,.29,.153),glaze,inside);
        diffuseColor.rgb=mix(diffuseColor.rgb,band*(.85+.22*wash),strip*detail);
        ridges+=strip*inside*detail*.31;
      }
      ridges+=detail*(grit.r*.39+reveal*(brick*.22-.3));
    } else if (kind<4.5) {
      vec2 timber=kind<3.5 ? uv : uv.yx;
      float pine=texture2D(tGrain,timber*vec2(2.8,.21)).g;
      float board=fract(timber.x*5.7);
      float join=1.-smoothstep(.006,.047,min(board,1.-board));
      float rings=sin(155.*timber.x+pine*12.+grit.g*2.);
      float weather=.58+.39*pine+.14*fract(floor(timber.x*5.7)*.381);
      diffuseColor.rgb*=weather+detail*(.102*rings-.45*join);
      ridges+=detail*(.35*pine+.053*rings-.18*join);
    } else if(kind<5.5 && gn.y>.6) {
      vec2 tile=uv*2.;
      vec2 p=abs(fract(tile)-.5);
      float joint=smoothstep(.477,.499,max(p.x,p.y));
      float petal=abs(p.x+p.y-.36);
      float motif=(1.-smoothstep(.013,.024,petal))*(1.-mod(floor(tile.x)+floor(tile.y),2.));
      diffuseColor.rgb*=.86+.22*fract(dot(floor(tile),vec2(.71,.31)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.28,.29),motif*detail*.57);
      diffuseColor.rgb*=1.-.45*joint*detail;
      ridges=detail*(grain.g*.35-.21*joint);
    } else if(kind>5.5) {
      float rim=1.-smoothstep(.002,.026,min(bottom,topEdge));
      float nick=rim*smoothstep(.67,.84,grit.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.246,.254,.248),nick*.58);
      ridges=grit.g*.12;
    }
  }
#endif
`;

export function supplyCase(paint,col,detailed) {
  const parts=[];
  function panel(x,y,z,w,h,d,color) {
    const g=paint(new T.BoxGeometry(w,h,d).translate(x,y,z),color);
    g.userData.finish=finish.enamel;
    parts.push(g);
  }
  const rubber=[.032,.034,.035], steel=[.23,.25,.23], brass=[.85,.49,.09];
  panel(0,0,0,.89,.65,.58,col);
  panel(0,.193,0,.91,.036,.602,rubber);
  panel(0,.277,0,.924,.126,.616,col);
  for (const side of [-1,1]) {
    panel(side*.351,0,0,.071,.707,.624,steel);
    panel(side*.351,.187,.32,.093,.132,.03,rubber);
    panel(side*.351,.175,.34,.059,.072,.018,brass);
    panel(side*.448,0,0,.019,.111,.235,rubber);
    panel(side*.461,.028,0,.024,.033,.196,steel);
    for(const z of [-.235,.235]) panel(side*.375,-.316,z,.174,.07,.154,rubber);
  }
  panel(0,-.028,.3,.429,.212,.025,rubber);
  panel(0,-.028,.316,.382,.168,.013,col);
  for(let i=-1;i<=1;i++) panel(i*.081,-.028,.33,.042,.10,.016,brass);
  return townGeometry(parts,detailed);
}

// Enamel shop plates. Mount the metal on the wall and batch it into the
// town mesh. Only the printed face gets its own texture.
export function supplyPlaque(s,parts,paint) {
  const cv=document.createElement('canvas');
  cv.width=640; cv.height=240;
  const pen=cv.getContext('2d'), cream='#fff2ce', gold='#ffcb64';
  const [ink,mid]=s.kind==='ammo' ? ['#123239','#17665f']
    : s.kind==='salsa' ? ['#491f1e','#a93922'] : ['#492142','#a42e60'];
  const enamel=pen.createLinearGradient(0,0,0,240);
  enamel.addColorStop(0,mid); enamel.addColorStop(1,ink);
  pen.fillStyle=enamel;
  pen.fillRect(0,0,640,240);
  pen.strokeStyle=gold; pen.lineWidth=5;
  pen.strokeRect(9,9,622,222);
  pen.fillStyle=cream;
  pen.textAlign='center';
  pen.font='900 74px Arial, sans-serif';
  pen.fillText(s.label,405,111,397);
  pen.fillStyle=gold;
  pen.font='bold 57px monospace';
  pen.fillText(s.cost+' PTS',405,188);
  pen.fillRect(186,44,3,152);
  pen.translate(100,120);
  pen.fillStyle=cream;
  if(s.kind==='ammo') {
    for(const x of [-38,0,38]) {
      pen.beginPath(); pen.moveTo(x-14,-13); pen.lineTo(x-10,-40);
      pen.lineTo(x,-61); pen.lineTo(x+10,-40); pen.lineTo(x+14,-13);
      pen.closePath(); pen.fill();
      pen.fillRect(x-14,-8,28,54); pen.fillRect(x-15,50,30,9);
    }
  } else if(s.kind==='grenade') {
    pen.beginPath();
    for(let i=0;i<14;i++) {
      const a=i*Math.PI/7, r=i%2?31:68;
      pen.lineTo(r*Math.sin(a),-r*Math.cos(a));
    }
    pen.closePath(); pen.fill();
    pen.fillStyle=mid;
    pen.beginPath(); pen.arc(0,0,17,0,2*Math.PI); pen.fill();
  } else {
    pen.beginPath(); pen.moveTo(-54,53);
    pen.bezierCurveTo(21,47,79,-32,34,-42);
    pen.bezierCurveTo(-19,-54,12,9,-54,53); pen.fill();
    pen.lineWidth=12; pen.beginPath(); pen.moveTo(24,-47);
    pen.quadraticCurveTo(20,-65,48,-67); pen.stroke();
  }
  const texture=new T.CanvasTexture(cv);
  texture.colorSpace=T.SRGBColorSpace;
  const y=s.y+(s.b==='michoacana'?1.73:1.59);
  const mount=g=>g.rotateY(s.yaw).translate(s.mx,y,s.mz);
  for(const [w,h,d,offset,color] of [
    [1.65,.662,.07,.023,[.069,.047,.032]],
    [1.615,.633,.038,.073,[.74,.39,.097]],
  ]) parts.push(paint(mount(new T.BoxGeometry(w,h,d).translate(0,0,offset)),color));
  for(const x of [-.714,.714]) for(const dy of [-.216,.216])
    parts.push(paint(mount(new T.CylinderGeometry(.018,.024,.024,8)
      .rotateX(Math.PI/2).translate(x,dy,.106)),[.93,.68,.29]));
  const face=mount(new T.PlaneGeometry(1.56,.585).translate(0,0,.096));
  return new T.Mesh(face,new T.MeshBasicMaterial({map:texture}));
}
