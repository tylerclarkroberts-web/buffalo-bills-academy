// Work in bind space. Skinning a dinosaur or opening a beetle's wing
// cases must carry the small-scale relief with it, including after a rig swap.
export function animalHide(mesh, kind) {
  const mat = mesh.material;
  const base = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const giant = kind === 'dino';
  const damp = { value: 0 };
  const render = mesh.onBeforeRender;
  mesh.onBeforeRender = function (renderer, scene, ...args) {
    damp.value = scene.userData.valleyDamp || 0;
    render.call(this, renderer, scene, ...args);
  };
  mat.customProgramCacheKey = () => key + '-hide-' + (giant ? 'scale' : 'chitin');
  mat.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer);
    shader.uniforms.hideDamp = damp;
    shader.vertexShader =
      'varying vec3 hidePoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      hidePoint=position;
    `
      );
    // Offset rows of scales with darker, irregular seams on the large
    // animals. Fine striations and a blue-green grazing sheen on chitin.
    shader.fragmentShader =
      'varying vec3 hidePoint;uniform float hideDamp;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float detail=1.-smoothstep(${giant ? '13.,43.' : '5.,16.'},length(vViewPosition));
      float enamel=0.;
      float relief=0.;
      vec3 hideP=hidePoint*${giant ? '17.' : '38.'};
      vec2 hideUV=vec2(hideP.z+hideP.x*.71,hideP.y+hideP.x*.42);
      float hideAA=1.-smoothstep(.25,1.1,length(fwidth(hideUV)));
      if(detail>.001){
        ${
          giant
            ? `
        hideUV.y*=1.27;
        hideUV.x+=.5*mod(floor(hideUV.y),2.)+.07*sin(1.6*hideUV.y);
        vec2 cell=fract(hideUV)-.5;
        vec3 v=fract(floor(hideUV).xyx*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        float hideSeed=fract((v.x+v.y)*v.z);
        relief=1.-smoothstep(.28,.6,length(cell)*(.94+.14*hideSeed));
        enamel=relief*hideAA;
        diffuseColor.rgb*=1.+(hideSeed*.13+relief*.31-.29)*hideAA*detail;
        diffuseColor.rgb*=.945+.055*sin(.28*hideP.z+.61*sin(hideP.x)+.5*hideP.y);
        `
            : `
        relief=.5+.5*sin(hideUV.x*5.+sin(hideUV.y*.42));
        enamel=.38+relief*hideAA*.42;
        diffuseColor.rgb*=.95+.09*enamel;
        `
        }
        diffuseColor.rgb*=1.-hideDamp*.12;
      }
    `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      float bump=detail*hideAA;
      normal=normalize(normal+vec3(dFdx(relief),dFdy(relief),0.)*bump*.33);
    `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float facingHide=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float sheen=detail*(.12+enamel*.88)*pow(1.-facingHide,2.)*(.22+hideDamp*.5);
      outgoingLight+=sheen*${giant ? 'vec3(.12,.17,.18)' : 'vec3(.12,.32,.34)'} + reflectedLight.directSpecular*(hideDamp+enamel*.44)*detail;
      #include <opaque_fragment>
    `
        );
  };
}
