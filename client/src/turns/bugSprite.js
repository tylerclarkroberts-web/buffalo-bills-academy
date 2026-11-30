// Loaded on demand by the Whose turn panel (dynamic import), so the lobby's main bundle doesn't carry the sprite code.
// Draws the viewer's partner bug once, still, into a small data URL the button and the "scurry" animation reuse.
import { BY_ID } from '../../../server/engine/creatures.js';
import { drawBug } from '../barn/sprite.js';

export function bugDataUrl(bug, px = 48, { flip = true } = {}) {
  const kind = BY_ID[bug?.speciesId];
  if (!kind || bug.speciesId === 'steeze') return null; // STEEZE never travels as a sprite; the emoji goes instead
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  drawBug(c.getContext('2d'), kind, { w: px, h: px, still: true, flip, fill: 0.95, style: bug.style || null, level: bug.level });
  return c.toDataURL('image/png');
}
