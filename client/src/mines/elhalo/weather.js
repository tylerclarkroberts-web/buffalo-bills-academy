import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Local scenery only. No additional lights, collision shapes or match state.
import * as T from 'three';
import { BOUNDS, creekWaterY, terrain, rng } from '../../../../server/elhalo/map.js';

export function canyonAir(scene, flags, rise) {
  const random=rng(1359);
  const wind={value:0}, sunlit={value:1};
  // Rotate the free edge around the line. Updating the corner positions
  // keeps the little cut-paper shadows in sync with the coloured flags.
  const paper=flags.geometry.attributes.position;
  const rest=paper.clone();
  paper.setUsage(T.DynamicDrawUsage);
  function flutter(t) {
    for(let i=0;i<paper.count;i+=4) {
      const dx=rest.getX(i+1)-rest.getX(i), dz=rest.getZ(i+1)-rest.getZ(i);
      const phase=t*2.4+rest.getX(i)*.58+rest.getZ(i)*.31;
      const angle=.16+.18*Math.sin(phase)+.07*Math.sin(phase*2.33);
      const swing=Math.sin(angle)*.78/Math.hypot(dx,dz);
      for(let j=i+2;j<i+4;j++) {
        paper.setXYZ(j,rest.getX(j)-dz*swing,rest.getY(j)+.78*(1-Math.cos(angle)),rest.getZ(j)+dx*swing);
      }
    }
    paper.needsUpdate=true;
  }

  // Dust wraps in a box around the camera. Fade at the boundary so the
  // wrap is never visible. The final particles rise out of the waterfall.
  const seeds=new Float32Array(296*3);
  for(let i=0;i<seeds.length;i++) seeds[i]=random();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(seeds,3));
  const flecks=new T.Points(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{wind,sunlit,rise,pool:{value:new T.Vector3(0,creekWaterY(BOUNDS.z0),BOUNDS.z0+.85)}},
    vertexShader:`
      uniform float wind, sunlit, rise;
      uniform vec3 pool;
      varying vec4 ink;
      void main() {
        vec3 p;
        bool mist=gl_VertexID>=232;
        if(mist) {
          float life=fract(position.y+wind*.62);
          p=pool+vec3((position.x-.5)*(3.+2.*life),rise+.1+1.75*life,position.z*1.9+life);
          ink=vec4(.56,.85,1.,.095*sin(life*3.14159));
        } else {
          vec3 travel=vec3(wind*.49,.39*sin(6.28*position.z+wind*.69),wind*.17);
          vec3 offset=mod(position*20.+travel-cameraPosition,20.)-10.;
          p=cameraPosition+offset;
          float d=length(offset);
          float fade=(1.-smoothstep(6.,10.,d))*smoothstep(1.1,2.8,d);
          ink=vec4(1.,.79,.41,sunlit*.44*fade);
        }
        vec4 view=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((mist?680.:14.)/max(1.,-view.z),1.,mist?95.:3.2);
      }`,
    fragmentShader:`
      varying vec4 ink;
      void main() {
        float soft=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(ink.rgb,ink.a*soft*soft);
        #include <colorspace_fragment>
      }`,
  }));
  flecks.frustumCulled=false;
  scene.add(flecks);

  const wings=crowGeometry();
  wings.setAttribute('phase',new T.InstancedBufferAttribute(new Float32Array([0,3,1,5,2,6,4]),1));
  const feathers=new T.MeshLambertMaterial({vertexColors:true});
  feathers.onBeforeCompile=s=>{
    s.uniforms.flight=wind;
    s.vertexShader='uniform float flight; attribute float phase;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float span=max(0.,abs(position.x)-.1);
      float beat=flight*12.+phase*5.-span*.92;
      float flap=pow(max(0.,sin(flight*1.1+phase)),3.)*sin(beat);
      transformed.y+=span*(.48*flap+.06*sin(flight*2.+phase));
      transformed.x*=1.-.12*flap*flap*span;
    `);
  };
  const flock=new T.InstancedMesh(wings,feathers,7);
  const bird=new T.Object3D();
  flock.frustumCulled=false;
  scene.add(flock);
  return (t,night,light)=>{
    wind.value=t;
    flutter(t);
    sunlit.value=(1-night)*light.w;
    flock.visible=night<.68;
    if(!flock.visible) return;
    for(let i=0;i<7;i++){
      const a=t*(.15+i*.009)+i*4.18, radius=11+i;
      bird.position.set(Math.sin(a)*radius,19+i*.83+Math.sin(a*3), (i<3?-36:29)+Math.cos(a)*radius);
      bird.rotation.set(0,a-Math.PI/2,.26+.08*Math.sin(a),'YXZ');
      bird.updateMatrix();
      flock.setMatrixAt(i,bird.matrix);
    }
    flock.instanceMatrix.needsUpdate=true;
  };
}

// Roadside ollas break locally, then get replaced once the road is clear.
export function pottery(scene,lighting,burst) {
  const pots=[[-9.3,-26,.95],[-9.24,-25.37,.66],[-9.34,-22.3,1.15],
    [8.22,.9,.88],[8.2,5.1,1.04],[-7.25,25.9,1],[-7.22,30.1,1.13]]
    .map(([x,z,s])=>({x,y:terrain(x,z),z,s,broken:0}));
  const shape=[[.12,0],[.16,.055],[.29,.26],[.31,.39],[.295,.43],[.28,.47],
    [.21,.54],[.146,.59],[.147,.66],[.184,.67],[.18,.708],[.117,.706],[.122,.54],[0,.45]];
  const geo=new T.LatheGeometry(shape.map(p=>new T.Vector2(...p)),14);
  const colors=[];
  for(let i=0;i<geo.attributes.position.count;i++) {
    const j=i%shape.length;
    colors.push(...(j>=11?[.09,.024,.014]:j===4||j===5?[.04,.56,.48]:
      j===3||j===6||j===10?[.92,.57,.15]:[.61,.14,.047]));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({vertexColors:true}),pots.length);
  mesh.receiveShadow=true;
  mesh.castShadow=lighting.live;
  lighting.apply(mesh.material,'actor');
  const temp=new T.Matrix4();
  const set=(p,i)=>{
    const size=p.broken?0:p.s;
    mesh.setMatrixAt(i,temp.makeScale(size,size,size).setPosition(p.x,p.y-.018,p.z));
    mesh.instanceMatrix.needsUpdate=true;
  };
  pots.forEach(set);
  scene.add(mesh);
  function breakPot(p,i) {
    p.broken=38;
    set(p,i);
    burst(p.x,p.y+.31,p.z);
  }
  return {
    impact(point) {
      pots.forEach((p,i)=>{
        if(!p.broken && Math.hypot(point.x-p.x,point.z-p.z,point.y-p.y-.32)<.86) breakPot(p,i);
      });
    },
    tick(dt,cart,eye) {
      pots.forEach((p,i)=>{
        const under=cart && Math.abs(p.y-cart.y)<1 && Math.hypot(p.x-cart.x,p.z-cart.z)<1.55;
        if(!p.broken && under) breakPot(p,i);
        else if(p.broken && !under) {
          p.broken=Math.max(.01,p.broken-dt);
          if(p.broken<=.01 && Math.hypot(p.x-eye.x,p.z-eye.z)>12) {
            p.broken=0;
            set(p,i);
          }
        }
      });
    },
  };
}
// A single flock draw. Each feather follows the bend of the wing at its
// own span, with the primaries trailing the shoulder on each downstroke.
export function crowGeometry() {
  const pieces=[];
  function feather(x,y,z,w,h,l,yaw,pitch,tone) {
    const g=new T.SphereGeometry(1,10,6).scale(w,h,l).rotateX(pitch).rotateY(yaw).translate(x,y,z);
    const col=new T.Color(tone), p=g.attributes.position, colors=[];
    for(let i=0;i<p.count;i++) colors.push(col.r,col.g,col.b);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    pieces.push(g);
  }
  feather(0,0,0,.115,.115,.31,0,.09,0x202335);
  feather(0,.06,-.24,.095,.1,.116,0,0,0x171826);
  feather(0,.044,-.355,.046,.034,.103,0,.18,0x322f37);
  for(let i=-3;i<=3;i++) feather(.032*i,0,.32,.042,.017,.23,i*.13,-.06,0x232136);
  for(const side of [-1,1]) {
    feather(.084*side,.085,-.284,.014,.015,.014,0,0,0xbf8852);
    feather(.295*side,.046,-.015,.293,.055,.183,side*.09,0,0x262d44);
    feather(.635*side,.081,.01,.26,.034,.133,-side*.27,0,0x303754);
    for(let i=0;i<8;i++) feather(side*(.15+i*.06),.04+i*.005,.12,.047,.018,.14,side*.13,-.08,0x212134);
    for(let i=0;i<8;i++) {
      const a=i/7;
      feather(side*(.875-.206*a),.069,.034+.144*a,.046,.016,.24-.064*a,
        side*(1.56-1.15*a),-.12,i%2 ? 0x191a29 : 0x212436);
    }
  }
  return mergeGeometries(pieces);
}
