import { looks } from '../../avatar/genbust.js';

// Keep the Academy seed and skin tone, including for photo avatars. No photos
// are loaded into the scene. Holly is the existing fictional barn dancer.
export function traitsOf(person) {
  if (person?.cast === 'holly') return {
    skin: '#f5cba6', hair: '#b4482a', style: 'long', shirt: '#d42b40',
    hat: '#f5efe2', smirk: 1, key: 'barn-dancer',
  };
  const seed = person?.avatar?.seed || person?.id || person?.cast || 'x';
  const { skin, hair, style, shirt, beard, brows, r } = looks(seed, person?.avatar?.skinTone);
  const hat = person?.hatColor || person?.hat || '#6b4426';
  return { skin, hair, style, shirt, beard, brows, hat, smirk: r() < 0.5 ? 1 : -1, key: `${seed}|${skin}|${hat}` };
}
