// All maps are linear data. RG = tangent normal XY, B = normalized
// luminance times occlusion, A = roughness. Keep fallback texels neutral.
import * as T from 'three';

export function surfaceLibrary() {
  let disposed=false;
  const uniforms={};
  const textures=[];
  const loader=new T.TextureLoader();
  const neutral=new T.DataTexture(new Uint8Array([128,128,138,175]),1,1);
  neutral.needsUpdate=true;
  for(const [id,file] of Object.entries({
    uCliff:'rock_face_03',uBed:'sandstone_cracks',uEarth:'dry_riverbed_rock',
    uLime:'rough_plaster_03',uSteel:'rusty_metal_02',uWood:'weathered_brown_planks',
  })) {
    const binding=uniforms[id]={value:neutral};
    const t=loader.load(new URL(`./assets/${file}.webp`,import.meta.url).href,map=>{
      if(!disposed) binding.value=map;
    });
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=8;
    textures.push(t);
  }
  return {uniforms,dispose(){disposed=true;neutral.dispose();textures.forEach(t=>t.dispose());}};
}

const surfaces={
  rock:`
    // Project along all three axes so the bedding carries over lips and caps.
    vec3 bedPos = uObject*.18;
    bedPos.y += .035*sin(bedPos.x*2.3+bedPos.z*1.4);
    vec3 weights = pow(abs(normalize(uAxis)),vec3(5.));
    weights /= max(.0001,dot(weights,vec3(1.)));
    vec4 rockScan = texture2D(uCliff,bedPos.zy)*weights.x+
      texture2D(uCliff,bedPos.xz)*weights.y+texture2D(uCliff,bedPos.xy)*weights.z;
    vec4 ledges = texture2D(uBed,stoneUV*vec2(.18,.26));
    field=mix(rockScan,ledges,.35+.26*weights.y);
    relief=.74;
    diffuseColor.rgb *= mix(vec3(.72,.53,.39),vec3(1.25,1.24,1.19),smoothstep(.25,.78,field.b));
    roughnessFactor=.53+.39*field.a;
  `,
  soil:`
    vec4 bedGrain=texture2D(uEarth,stoneUV*.56);
    vec4 sand=texture2D(uBed,stoneUV*.25);
    float rubble=smoothstep(.46,.74,sand.b+.22*bedGrain.b+.20*vSplat.z);
    rubble*=1.-.84*onRoad;
    field=mix(sand,bedGrain,rubble);
    relief=.13+.47*rubble;
    float moisture=max(vWet.y,smoothstep(.025,.19,vWet.x));
    roughnessFactor=mix(.68+.28*field.a,.26,moisture);
    diffuseColor.rgb*=mix(.68+field.b*.59,.36+field.b*1.12,rubble);
  `,
  town:`
    float finishId=vSurface.x;
    bool board=finishId>2.5 && finishId<4.5;
    bool paintedSteel=finishId>5.5;
    vec4 plaster=texture2D(uLime,stoneUV*.39);
    vec4 timber=texture2D(uWood,(finishId<3.5?stoneUV.yx:stoneUV)*vec2(.33,.47));
    vec4 metal=texture2D(uSteel,stoneUV*.63);
    field=board ? timber : paintedSteel ? metal : plaster;
    float tile=float(finishId>4.5 && finishId<5.5);
    relief=finishId<.5 ? .04 : board ? .54 : paintedSteel ? .18 : .47-.41*tile;
    roughnessFactor=paintedSteel ? .18+.47*field.a : mix(.57+.36*field.a,.26,tile);
    metalnessFactor=paintedSteel ? .58 : 0.;
    diffuseColor.rgb *= mix(1.,.33+1.24*field.b,finishId<.5 ? .18 : .86);
  `,
  gear:`
    field=texture2D(uSteel,stoneUV*4.7);
    float brightness=max(vColor.r,max(vColor.g,vColor.b));
    float plastic=1.-smoothstep(.023,.095,brightness);
    float trim=smoothstep(.21,.53,vColor.r-vColor.b);
    float glass=smoothstep(.14,.38,vColor.g-vColor.r)*step(.14,vColor.b);
    float chips=smoothstep(.62,.81,field.b);
    roughnessFactor=clamp(.23+.32*field.a+.25*plastic-.15*trim-.21*glass-.13*chips,.105,.9);
    metalnessFactor=clamp(.65-.57*plastic+.25*trim+.17*chips,.04,.94);
    relief=.125+.1*plastic;
    // Milled faces show lengthwise chatter and short exposed slivers.
    vec2 brushed=vec2(uObject.z,dot(uObject.xy,vec2(.64,1.)));
    float mill=sin(brushed.y*2530.+sin(brushed.x*46.)*.51);
    float scuff=smoothstep(.68,.81,field.b+.08*mill);
    float rim=1.-max(0.,dot(normal,normalize(vViewPosition)));
    roughnessFactor=clamp(roughnessFactor+.036*mill-.095*scuff,.12,.88);
    diffuseColor.rgb*=.74+.47*field.b+.04*mill;
    diffuseColor.rgb+=vec3(.27,.255,.24)*scuff*(.18+.69*rim);
    if(glass>.5){
      roughnessFactor=.085;
      metalnessFactor=.82;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04,.33,.48),rim);
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45,.41,.36),.25*chips);
  `,
  armor:`
    field=texture2D(uSteel,stoneUV*2.3);
    float visor=step(.39,vColor.r)*step(.16,vColor.r-vColor.b)*step(1.99,uObject.y);
    float shell=smoothstep(.065,.44,max(vColor.g,vColor.r));
    metalnessFactor=mix(.065,.44,shell)+visor*.41;
    roughnessFactor=mix(.74,.21+.29*field.a,shell)*(1.-.72*visor);
    relief=.15*(1.-visor);
    diffuseColor.rgb *= .82+.34*field.b;
  `,
  vehicle:`
    field=texture2D(uSteel,stoneUV*.83);
    float rubber=1.-smoothstep(.06,.21,max(vColor.g,vColor.r));
    float dirt=1.-smoothstep(.14,.91,uObject.y+field.b*.28);
    metalnessFactor=(1.-rubber)*.53;
    roughnessFactor=mix(.19+.24*field.a,.83,max(rubber,dirt));
    relief=.17+.24*dirt;
    diffuseColor.rgb*=.68+.62*field.b;
  `,
  cloth:`
    field=texture2D(uLime,stoneUV*2.9);
    relief=.21;
    roughnessFactor=.89;
    diffuseColor.rgb*=.74+.49*field.b;
  `
};

// Keep the object's bind coordinates through skinning. This also works on
// the procedural kits whose pieces share no UV atlas.
export function surface(m,library,kind) {
  if(!library) return m;
  const prior=m.onBeforeCompile, key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-ultra-'+kind;
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    Object.assign(s.uniforms,library.uniforms);
    const vary='varying vec3 uObject, uAxis;\n';
    s.vertexShader=vary+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nuObject=position; uAxis=normal;');
    s.fragmentShader=vary+'uniform sampler2D uSteel,uLime,uWood,uCliff,uBed,uEarth;\n'+s.fragmentShader.replace(
      '#include <lights_physical_fragment>',`
        vec3 axisMask=abs(uAxis);
        vec2 stoneUV=axisMask.y>max(axisMask.x,axisMask.z)?uObject.xz:(axisMask.x>axisMask.z?uObject.zy:uObject.xy);
        vec4 field;
        float relief;
        {
          ${surfaces[kind]}
        }
        // Derivative cotangent frame, with a safe fallback at degenerate edges.
        vec3 screenX=dFdx(-vViewPosition), screenY=dFdy(-vViewPosition);
        vec2 sX=dFdx(stoneUV), sY=dFdy(stoneUV);
        vec3 perpX=cross(screenY,normal), perpY=cross(normal,screenX);
        vec3 tanU=perpX*sX.x+perpY*sY.x, tanV=perpX*sX.y+perpY*sY.y;
        float len2=max(dot(tanU,tanU),dot(tanV,tanV));
        vec2 tilt=field.rg*2.-1.;
        normal=normalize(normal+relief*(tanU*tilt.x+tanV*tilt.y)*inversesqrt(max(1e-15,len2)));
        #include <lights_physical_fragment>`);
  };
  return m;
}

// Preserve material hooks for dyes, moving joints, hit flashes and damage.
export function physicalKit(root,library,kind) {
  const swaps=new Map();
  root.traverse(o=>{
    const old=o.material;
    if(!old?.vertexColors || old.transparent || !(old.isMeshLambertMaterial || old.isMeshPhongMaterial)) return;
    if(!swaps.has(old)) {
      const m=new T.MeshStandardMaterial({vertexColors:true,side:old.side,flatShading:old.flatShading,
        color:old.color,emissive:old.emissive,emissiveIntensity:old.emissiveIntensity});
      m.defines={...m.defines,...old.defines};
      m.onBeforeCompile=old.onBeforeCompile;
      m.customProgramCacheKey=()=>old.customProgramCacheKey()+'-physical';
      m.addEventListener('dispose',()=>old.dispose());
      swaps.set(old,surface(m,library,typeof kind==='function'?kind(old):kind));
    }
    o.material=swaps.get(old);
  });
  return swaps;
}

// Reflect across the sloped creek bed. Use the original projection for UVs
// and move only the reflection camera's near clip plane to the water line.
export function reflections(renderer,scene,water,hands,preview) {
  const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  const cube=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType});
  const probe=new T.CubeCamera(.25,350,cube);
  const plane=new T.Plane(new T.Vector3(0,1,.014),.014).normalize();
  const reflected=new T.PerspectiveCamera();
  const clip=new T.Plane(), c=new T.Vector4(), q=new T.Vector4(), dir=new T.Vector3();
  const projection=new T.Matrix4(), enabled={value:0};
  const m=water.material, prior=m.onBeforeCompile;
  m.onBeforeCompile=(s,r)=>{
    prior.call(m,s,r);
    Object.assign(s.uniforms,{riverMap:{value:rt.texture},riverVP:{value:projection},mirrorOn:enabled});
    s.fragmentShader='uniform sampler2D riverMap; uniform mat4 riverVP; uniform float mirrorOn;\n'+
      s.fragmentShader.replace('outgoingLight = mix(outgoingLight, reflection,',`
        vec4 reflectedPos=riverVP*vec4(vWater,1.);
        vec2 uvR=reflectedPos.xy/max(.001,reflectedPos.w)*.5+.5;
        uvR+=(1.-uChristmas)*.008*(ripple+swell.xy*4.+chop.xy*3.)*(1.-foam);
        vec2 edge=min(uvR,1.-uvR);
        float visible=mirrorOn*(1.-rise)*smoothstep(.0,.046,min(edge.x,edge.y));
        reflection=mix(reflection,texture2D(riverMap,uvR).rgb,visible);
        fres=mix(fres,.28+.72*fres,visible);
        outgoingLight = mix(outgoingLight, reflection,`);
  };
  let hour=-2, frames=0, wasIndoors;
  return {
    update(camera,night,submerged,indoors){
      camera.updateMatrixWorld();
      hands.environmentRotation.setFromRotationMatrix(camera.matrixWorldInverse);
      const d=plane.distanceToPoint(camera.position);
      // Crossing a threshold invalidates the reflection even on a short walk.
      const capture=frames++===3 || wasIndoors!==indoors || Math.abs(hour-night)>.32 || probe.position.distanceToSquared(camera.position)>400;
      enabled.value=Number(!submerged && d>.06 && water.visible);
      if (!capture && !enabled.value) return;
      const autoClear=renderer.autoClear;
      const target=renderer.getRenderTarget(), shadows=renderer.shadowMap.autoUpdate, visible=water.visible;
      renderer.shadowMap.autoUpdate=false;
      water.visible=false;
      try {
        if(capture) {
          hour=night;
          wasIndoors=indoors;
          probe.position.copy(camera.position);
          // No feedback from the previous probe. CubeCamera marks PMREM dirty.
          const previous=scene.environment;
          scene.environment=null;
          renderer.autoClear=true;
          try {
            probe.update(renderer,scene);
          } finally {
            scene.environment=previous;
          }
          scene.environment=hands.environment=preview.environment=cube.texture;
          scene.environmentIntensity=.28;
          preview.environmentIntensity=.82;
          hands.environmentIntensity=indoors ? .32 : .82;
        }
        if(!enabled.value) return;
        const {width,height}=renderer.domElement;
        rt.setSize(Math.max(1,width>>1),Math.max(1,height>>1));
        reflected.position.copy(camera.position).addScaledVector(plane.normal,-2*d);
        reflected.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(plane.normal);
        reflected.lookAt(camera.getWorldDirection(dir).reflect(plane.normal).add(reflected.position));
        reflected.updateMatrixWorld();
        const p=reflected.projectionMatrix.copy(camera.projectionMatrix), e=p.elements;
        projection.multiplyMatrices(p,reflected.matrixWorldInverse);
        clip.copy(plane).applyMatrix4(reflected.matrixWorldInverse);
        c.set(clip.normal.x,clip.normal.y,clip.normal.z,clip.constant);
        q.set((Math.sign(c.x)+e[8])/e[0],(Math.sign(c.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
        c.multiplyScalar(2/c.dot(q));
        e[2]=c.x; e[6]=c.y; e[10]=c.z+1; e[14]=c.w;
        reflected.projectionMatrixInverse.copy(p).invert();
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene,reflected);
      } finally {
        renderer.setRenderTarget(target);
        renderer.autoClear=autoClear;
        renderer.shadowMap.autoUpdate=shadows;
        water.visible=visible;
      }
    },
    dispose(){cube.dispose();rt.dispose();}
  };
}
