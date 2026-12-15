import { hashSeed, looks } from '../avatar/genbust.js';
import { SKIN_TONES } from '../engine/avatar-appearance.js';

// Unset dyes and features follow the Academy avatar. Only overrides go on file.
export const ranges = {
  height: [85, 115, 100], weight: [75, 135, 100], head: [80, 135, 100],
  headWidth: [70, 115, 100], headHeight: [90, 130, 100], jaw: [65, 115, 100],
  zoom: [60, 300, 100], width: [60, 200, 100], x: [-45, 45, 0], y: [-45, 45, 0],
  tilt: [-30, 30, 0], light: [70, 165, 100],
};
export const options = {
  photo: [false, true], skin: SKIN_TONES,
  style: ['short', 'buzz', 'long', 'bun', 'bald'],
  beard: ['none', 'mustache', 'goatee', 'full'],
  glasses: ['none', 'round', 'shades'],
};
const dyes = ['jacket', 'helmet', 'hair', 'whiskers'];

export function validOutfit(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, v]) => {
    if (Object.hasOwn(options, key)) return options[key].includes(v);
    if (dyes.includes(key)) return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    if (!Object.hasOwn(ranges, key)) return false;
    const [min, max] = ranges[key];
    return Number.isInteger(v) && v >= min && v <= max;
  });
}

export function lockerFor(id, avatar, saved) {
  const seed = avatar?.seed || id;
  const { skin, shirt, hair, style, beard } = looks(seed, avatar?.skinTone);
  const photo = avatar?.kind === 'photo' ? hashSeed(avatar.v ?? 0) : null;
  return {
    gen: hashSeed(seed), photo,
    defaults: {
      skin, jacket: avatar?.wear?.skin?.c || shirt, helmet: '#f5a822',
      style: style === 'quiff' ? 'short' : style, hair,
      beard: beard ? 'full' : 'none', whiskers: hair, glasses: 'none', photo: false,
    },
    saved: validOutfit(saved) ? saved : null,
  };
}

// The office preview and the server resolve the same draft. No unused photo
// reference or crop travels to other players when the miner opts out.
export function fieldLook({ gen, photo, defaults }, choices) {
  const { skin = defaults.skin, jacket = defaults.jacket, photo: usePhoto,
    x, y, zoom, width, tilt, light, ...outfit } = choices ?? {};
  const face = usePhoto && photo != null ? { photo } : { gen };
  if (face.photo != null) {
    face.fit = { x, y, zoom, width, tilt, light };
    delete outfit.beard;
    delete outfit.whiskers;
  }
  return { colors: { skin, jacket }, face, outfit };
}
