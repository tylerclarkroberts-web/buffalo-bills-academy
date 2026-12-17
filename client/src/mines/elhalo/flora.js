import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, terrain } from '../../../../server/elhalo/map.js';

// Skin coordinates run along ribs on the columns and across the flattened
// cheeks on the pears. Fruit uses a constant coordinate outside that range.
function finish(g, color, pad = false) {
  const p = g.attributes.position, rgb = [], uv = [];
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i);
    const k = .78 + y*.26 + Math.abs(x)*.09;
    rgb.push(...color.map(c=>c*k));
    if (pad) {
      uv.push(x*2.8, y*3.7);
      p.setXYZ(i, x*(.25+.036*y), y*.38, p.getZ(i)*.091);
    } else uv.push(0,-20);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if (pad) g.computeVertexNormals();
  return g;
}

function bloom(parts, x,y,z, size, low) {
  const fruit = finish(new T.SphereGeometry(1,low?5:8,5),[.92,.021,.128]);
  parts.push(fruit.scale(size,size*1.38,size).translate(x,y,z));
  const pollen = finish(new T.SphereGeometry(1,6,3),[1,.61,.056]);
  parts.push(pollen.scale(size*.57,size*.55,size*.57).translate(x,y+size*1.36,z));
  if (low) return;
  for (let i=0;i<6;i++) {
    const petal = finish(new T.SphereGeometry(1,4,2),[1,.135,.087]);
    parts.push(petal.scale(size*.43,size*.78,size*.19).rotateX(.63)
      .translate(0,size*1.44,size*.61).rotateY(i*Math.PI/3).translate(x,y,z));
  }
}

export function pricklyPear(low) {
  const parts=[];
  // Fan out from a woody basal pad. Tilt each pad around its own joint.
  for(const [x,y,z,lean,yaw,fruit] of [
    [0,.28,0,.07,0,0],[-.24,.76,0,.69,.6,0],[.17,.8,.02,-.38,-.52,0],
    [-.46,1.25,-.06,.19,-.5,1],[.42,1.24,.11,-.58,.78,1],
    [-.035,1.27,-.1,.51,-.19,0],[-.13,1.76,-.12,-.12,.43,1],
    [.03,.57,.29,-.77,1.48,1]
  ]) {
    const pad=finish(new T.SphereGeometry(1,low?8:16,low?6:10),
      [.058+y*.06,.198+y*.093,.074+y*.026],true);
    parts.push(pad.rotateZ(lean).rotateY(yaw).translate(x,y,z));
    if (fruit) bloom(parts,x-.37*Math.sin(lean)*Math.cos(yaw),y+.37*Math.cos(lean),
      z+.37*Math.sin(lean)*Math.sin(yaw),.072,low);
  }
  return mergeGeometries(parts);
}

export function saguaro(p,low) {
  const parts=[];
  // Sweep a scalloped cross section around each elbow. Duplicate the seam
  // so the last row of spines meets the first without stretching.
  function stem(path,ribs) {
    const pos=[], uv=[], rgb=[], indices=[], steps=low?2:4, n=ribs*steps;
    let length=0;
    for(let i=0;i<path.length;i++) {
      const [x,y,r]=path[i], a=path[Math.max(0,i-1)], b=path[Math.min(path.length-1,i+1)];
      const tilt=Math.atan2(b[0]-a[0],b[1]-a[1]);
      if(i) length+=Math.hypot(x-a[0],y-a[1]);
      for(let j=0;j<=n;j++) {
        const t=j/n*Math.PI*2, ridge=.5+.5*Math.cos(t*ribs);
        const radius=r*(.9+.1*ridge), w=Math.cos(t)*radius;
        pos.push(x+w*Math.cos(tilt),y-w*Math.sin(tilt),radius*Math.sin(t));
        uv.push(j/steps,length*10);
        const k=(.55+ridge*.45)*(.48+.52*Math.min(1,Math.max(0,y/1.3)));
        rgb.push((.09+.064*ridge)*k,(.25+.089*ridge)*k,.091*k);
        const v=i*(n+1)+j;
        if(i&&j) indices.push(v-n-2,v-1,v,v-n-2,v,v-n-1);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    parts.push(g);
  }
  const h=p.h;
  stem([[0,-.2,.204],[0,.32,.24],[0,h*.54,.25],[0,h-.16,.213],
    [0,h-.06,.19],[0,h+.015,.132],[0,h+.053,.006]],13);
  for(const {s,at,len} of p.arms) {
    const top=at+len;
    stem([[.13*s,at+.142,.13],[.34*s,at+.142,.143],[.47*s,at+.179,.145],
      [.565*s,at+.27,.137],[.6*s,at+.416,.134],[.6*s,top-.117,.126],
      [.6*s,top-.039,.093],[.6*s,top,.005]],8);
  }
  for(let i=0;i<(low?1:3);i++) bloom(parts,.105*Math.cos(i*2.1),h+.064,.105*Math.sin(i*2.1),.052,low);
  return mergeGeometries(parts).translate(p.x,p.y,p.z);
}

export function cactusSkin(material) {
  // Chain after the wind hook. Fade the fine pattern before it shimmers.
  const prior=material.onBeforeCompile;
  material.onBeforeCompile=(sh,renderer)=>{
    prior(sh,renderer);
    sh.vertexShader='varying vec2 skinGrid;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nskinGrid=uv;');
    sh.fragmentShader='varying vec2 skinGrid;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 grid=skinGrid;
      float fade=1.-smoothstep(.14,.63,length(fwidth(grid)));
      if(grid.y > -10. && fade>0.) {
        float mottling=sin(grid.x*5.1+sin(4.2*grid.y))*sin(6.7*grid.y+grid.x);
        float freckles=fract(sin(dot(floor(grid*15.),vec2(17.13,53.7)))*1457.);
        diffuseColor.rgb*=1.+fade*(.082*mottling+(.5-freckles)*.135);
        diffuseColor.rgb+=vec3(.116,.054,.004)*max(.0,mottling-.47)*fade;
        grid.y+=.5*mod(floor(grid.x+.5),2.);
        vec2 q=fract(grid+.5)-.5;
        float d=length(q);
        float thorn=1.-smoothstep(.018,.044,abs(q.x)-q.y*.095);
        float dotMask=1.-smoothstep(.041,.098,d);
        diffuseColor.rgb*=1.-.47*fade*(1.-smoothstep(.08,.16,d));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.706,.308),
          fade*max(dotMask,thorn*(1.-smoothstep(.04,.28,abs(q.y-.06))))*.84);
      }`);
  };
}

// Layer small fans of blue agave and straw along the existing plant bases.
// Fold the blades along their midribs to catch both sky and ground light.
export function undergrowth(p,scale,low) {
  const random=rng(Math.floor(p.x*3857+p.z*127));
  const position=[], color=[];
  const shrub=p.k==='shrub';
  const fans=shrub?6:3;
  for(let f=0;f<fans;f++) {
    const angle=f*2.4+random(), distance=shrub ? f*.106 : .36+random()*.41;
    const x=p.x+distance*Math.cos(angle),z=p.z+distance*Math.sin(angle);
    const y=terrain(x,z)-.045;
    const agave=shrub && f===0;
    const size=agave ? scale*1.13 : (.18+random()*.27)*(shrub?1.21:.87);
    const count=low ? 10 : agave ? 32 : 21;
    for(let i=0;i<count;i++) {
      const a=i*2.4+random()*.4, c=Math.cos(a),s=Math.sin(a), t=i/count;
      const w=agave ? .051 : .012, reach=(1-t)*size*(.67+random()*.4);
      const h=size*(.32+.64*t)*(.84+.34*random());
      const root=[x+c*reach*.28,y,z+s*reach*.28];
      const tip=[x+c*reach,y+h,z+s*reach];
      const mid=[x+c*reach*.55,y+h*.64,z+s*reach*.55];
      const edge=side=>[mid[0]+s*w*side,mid[1]-.46*w,mid[2]-c*w*side];
      const tone=agave ? [.108,.318,.209] : [.49,.337+random()*.16,.095];
      for(const side of [-1,1]) {
        const e=edge(side);
        for(const v of [root,e,mid,mid,e,tip,root,mid,e,mid,tip,e]) {
          position.push(...v);
          const k=v===root ? .19 : v===tip ? 1.55 : v===e ? .91 : .61;
          color.push(tone[0]*k,tone[1]*k,tone[2]*k);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.computeVertexNormals();
  return g;
}
