// Local scenery only. No additional lights, collision shapes or match state.
import * as T from 'three';
import { BOUNDS, creekWaterY, terrain, rng } from '../../../../server/elhalo/map.js';

export function canyonAir(scene, plants, flags, rise) {
  const random=rng(1359);
  const wind={value:0}, sunlit={value:1};
  // Keep the cactus roots still. The upper pads take a slight bend.
  plants.material.onBeforeCompile=s=>{
    s.uniforms.windTime=wind;
    s.vertexShader='uniform float windTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float gust=windTime*1.8+dot(instanceMatrix[3].xz,vec2(.6,.17));
      transformed.x+=.011*position.y*position.y*(sin(gust)+.31*sin(2.7*gust));
    `);
  };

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

  // Circling buzzards, with a few strokes between long glides.
  const wings=new T.BufferGeometry(), vertices=[];
  for(const s of [-1,1]) vertices.push(0,0,-.17, s*.5,.11,-.1, 0,0,.15,
    0,0,.15, s*.5,.11,-.1, s*.51,.1,.12, s*.51,.1,.12, s*.5,.11,-.1, s*.94,.07,.18);
  wings.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const flock=new T.InstancedMesh(wings,new T.MeshBasicMaterial({color:0x392827,side:T.DoubleSide}),7);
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
    const wing=wings.attributes.position;
    const flap=Math.max(0,Math.sin(t*1.1))**4*Math.sin(t*12);
    for(const tip of [8,17]) wing.setY(tip,.07+.31*flap);
    wing.needsUpdate=true;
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
