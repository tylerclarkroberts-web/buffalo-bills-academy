import * as T from 'three';

// A 48 m square of springy ground cover. World-space wrapping keeps individual
// blades attached to their roots when the camera moves or a cell streams in.
// R/G point away from a footprint. B is compression, A its recovery rate.
const size = 96,
  span = size / 2;
const { abs, ceil, exp, max, round, sqrt } = Math;
export function brushField() {
  const bytes = new Uint8Array(size * size * 4);
  const texture = new T.DataTexture(bytes, size, size);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  let lastX = Infinity,
    lastZ = Infinity,
    elapsed = 0;

  function press(x, z, radius, weight) {
    if (abs(x - lastX) > 19 || abs(z - lastZ) > 19) return;
    for (let j = ceil((z - radius) * 2); j <= (z + radius) * 2; j++) {
      for (let i = ceil((x - radius) * 2); i <= (x + radius) * 2; i++) {
        const dx = i * 0.5 - x,
          dz = j * 0.5 - z;
        const d = sqrt(dx * dx + dz * dz);
        if (d >= radius) continue;
        const k = 4 * ((((j % size) + size) % size) * size + (((i % size) + size) % size));
        const f = 1 - d / radius,
          strength = round(255 * f * f * (3 - 2 * f));
        if (strength < bytes[k + 2]) continue;
        const gain = 127 / max(0.3, d);
        bytes[k] = 128 + dx * gain;
        bytes[k + 1] = 128 + dz * gain;
        bytes[k + 2] = strength;
        bytes[k + 3] = weight;
      }
    }
  }

  return {
    texture,
    update(x, z, dt, state, reduced) {
      if (reduced) {
        if (lastX !== Infinity) {
          bytes.fill(0);
          texture.needsUpdate = true;
          lastX = Infinity;
        }
        return;
      }
      elapsed += dt;
      if (abs(x - lastX) + abs(z - lastZ) > 9) bytes.fill(0);
      else if (elapsed < 1 / 40) return;
      else {
        // Ferns spring up behind a miner, but a big animal leaves a longer path.
        const light = exp(-elapsed * 3.7),
          heavy = exp(-elapsed * 1.17);
        for (let k = 2; k < bytes.length; k += 4) {
          if (bytes[k]) bytes[k] *= bytes[k + 1] ? heavy : light;
        }
      }
      elapsed = 0;
      lastX = x;
      lastZ = z;
      press(x, z, 1.51, 0);
      for (const w of state.wilds || []) {
        if (!(w.altitude > 0.65)) press(w.x, w.z, 1.36, 0);
      }
      for (const p of state.players || []) {
        if (p.partner?.hp && !(p.partner.altitude > 0.65)) press(p.partner.x, p.partner.z, 1.32, 0);
        if (p.id !== state.me) press(p.x, p.z, 1.51, 0);
      }
      for (const d of state.dinosaurs || []) {
        if (d.fade <= 0 || d.swimming) continue;
        const small = d.species === 'velociraptor';
        press(d.x, d.z, small ? 1.47 : d.species === 'brontosaurus' ? 4.36 : 3.1, small ? 0 : 1);
      }
      texture.needsUpdate = true;
    },
  };
}

// Stay inside the unwrapped centre even on a diagonal or during a sprint.
export const bendStems = `
  float rootRange = distance(place, walker);
  if (rootRange < 20. && gust > 0.) {
    vec3 footprint = texture2D(brush, place / ${span}. + vec2(.5 / ${size}.)).rgb;
    vec2 away = (footprint.xy * 255. - 128.) / 127.;
    float press = footprint.z * (1. - smoothstep(16.,20.,rootRange));
    vec3 offset = vec3(away.x,-.82,away.y) * press;
    transformed += (offset * mat3(instanceMatrix)) * min(1.,tip) * .78 / instanceMatrix[1].y;
  }
`;
