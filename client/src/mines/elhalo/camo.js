// Swap only the visible meshes for one frame. Hands, clothes, skinned bodies
// and carried items share the effect without tinting another copy of the model.
import * as THREE from 'three';

export function activeCamo(reduced) {
  const clock = { value: 0 }, originals = new Map();
  function shimmer(revealed) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: revealed ? .36 : .032, depthWrite: false, fog: false,
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.phase = clock;
      shader.vertexShader = 'varying vec3 camoPos;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\ncamoPos = mvPosition.xyz;');
      shader.fragmentShader = 'varying vec3 camoPos; uniform float phase;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>', `
          vec3 n = normalize(cross(dFdx(camoPos), dFdy(camoPos)));
          float fresnel = pow(1. - abs(dot(normalize(camoPos), n)), 2.);
          vec2 p = camoPos.xy / max(.1, -camoPos.z);
          float wave = sin(p.y * 84. + phase * 3. + sin(p.x * 44. - phase) + n.x
            + 2.2*sin(dot(p, vec2(18.,26.))+phase*.81) + sin(p.y*162. - p.x*43.));
          float glint = smoothstep(.73, 1., wave) * (.5 + .5 * sin(phase + p.x * 17.));
          outgoingLight = mix(vec3(.12,.32,.39), vec3(.54,1.,1.), glint + .35*fresnel);
          diffuseColor.a += .17*fresnel + .11*glint;
          #include <opaque_fragment>`);
    };
    return mat;
  }
  const cloak = shimmer(false), flash = shimmer(true);
  return {
    apply(root, revealed, time) {
      clock.value = reduced ? 0 : time;
      root.traverseVisible(o => {
        if (!o.isMesh) return;
        originals.set(o, o.material);
        o.material = revealed ? flash : cloak;
      });
    },
    restore() {
      for (const [o, mat] of originals) o.material = mat;
      originals.clear();
    },
    dispose() { cloak.dispose(); flash.dispose(); },
  };
}
