import { makeFrenzy } from './feedingFrenzy.js';
import { aftermath } from './aftermath.js';
import { echoes } from './timeEcho.js';
import { makeHaunts } from './haunts.js';
import * as T from 'three';
import { surface, height, waterDepth } from '../../../server/valley/land.js';

// One real light for the local miner, even in a full camp. Other helmets
// get visible lenses, without making every leaf pay for seven more lights.
export function makeNightField(scene, camera, atlas) {
  const haunts = makeHaunts(scene, atlas);
  const frenzy = makeFrenzy(scene);
  const evidence = aftermath(scene),
    anomalies = echoes(scene);
  const lamp = new T.SpotLight(0xffe7b4, 0, 38, Math.PI / 6, 0.62, 1.66);
  const shaft = new T.Mesh(
    new T.ConeGeometry(6.6, 26, 18, 1, true).translate(0, -13, 0).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: T.AdditiveBlending,
      uniforms: { mist: { value: 0 } },
      vertexShader: `
        varying vec3 beam;
        void main(){beam=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        uniform float mist;varying vec3 beam;
        void main(){
          float dust=(1.-smoothstep(1.,26.,beam.z))*smoothstep(.1,2.,beam.z);
          gl_FragColor=vec4(.96,.85,.62,mist*dust);
        }
      `,
    })
  );
  const lenses = new T.InstancedMesh(
    new T.SphereGeometry(0.064, 7, 5),
    new T.MeshBasicMaterial({ color: 0xffebc2, toneMapped: false }),
    8
  );
  lenses.frustumCulled = false;
  const point = new T.Object3D(),
    direction = new T.Vector3();
  scene.add(lamp, lamp.target, shaft, lenses);
  return {
    update(s, me, time, quality, low, hidden, reduced, actors) {
      evidence.update(s, me, reduced ? 0 : time, low, hidden);
      frenzy.update(s, me, reduced ? 0 : time, low, hidden);
      anomalies(s, me, time, reduced, hidden, actors?.get(me.id)?.portrait);
      haunts.update(s, me, reduced ? 0 : time, quality, low, hidden);
      scene.userData.valleyDamp = Math.max(s.gale || 0, s.weather === 'rain' ? 0.88 : 0);
      const on = me.lamp && !hidden;
      const wet = me.dive > 0.45;
      const fog = s.weather === 'mist' || s.gale > 0.48 || wet;
      // Keep the light in the shader when switched off to avoid a recompile.
      lamp.intensity = on ? (wet ? 84 : s.night ? 235 : 166) : 0;
      lamp.distance = wet ? 14 : 38;
      shaft.visible = !!on;
      lenses.count = 0;
      if (!hidden)
        for (const p of s.players) {
          if (!p.lamp || lenses.count >= 8) continue;
          const { x, z, yaw } = p;
          const floor = p.swimming
            ? surface(x, z, s.sea) - 0.97 - (p.dive || 0) * Math.max(0, waterDepth(x, z, s.sea) - 1.45)
            : height(x, z);
          point.position.set(x + 0.21 * Math.sin(yaw), floor + (p.sneaking ? 1.52 : 1.87), z - 0.21 * Math.cos(yaw));
          actors?.get(p.id)?.lampPosition(point.position);
          point.updateMatrix();
          lenses.setMatrixAt(lenses.count++, point.matrix);
          if (p.id !== me.id) continue;
          camera.getWorldDirection(direction);
          direction.y = T.MathUtils.clamp(direction.y * 0.48, -0.55, 0.32);
          direction.normalize();
          lamp.position.copy(point.position).addScaledVector(direction, 0.18);
          lamp.target.position.copy(lamp.position).addScaledVector(direction, 12);
          shaft.position.copy(lamp.position);
          shaft.lookAt(lamp.target.position);
          shaft.scale.z = wet ? 0.55 : 1;
          shaft.material.uniforms.mist.value = fog ? 0.16 : s.night ? 0.095 : 0.04;
        }
      if (lenses.count) lenses.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      frenzy.dispose();
      evidence.dispose();
      haunts.dispose();
      lamp.dispose();
      lenses.dispose();
    },
  };
}
