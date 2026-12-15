import { lineOfSight, TILE } from './stalker.js';

// One quiet moment can last for the whole walk down. Don't reward standing
// still with an endless sequence of captions.
const moments = {
  rescue: [
    (name) => `${name} looks back. You remember the two taps on your helmet at the pit.`,
    (name) => `${name} taps the rail twice, like your helmet after the rescue. You tap twice back.`,
  ],
  wait: [
    (name) => `${name} waits for the sound of your boots.`,
    (name) => `${name} could be halfway there by now. Still waiting for you.`,
    (name) => `${name} stops at the bend to count heads. Two.`,
  ],
  company: [
    (name) => `${name} settles in beside your boot. Break time for both of you.`,
    (name) => `${name} picks a bit of gravel out of your laces.`,
    (name) => `${name} is happy just to be down here with you.`,
    (name) => `${name} gets a whole tunnel and picks the spot beside you.`,
  ],
  pool: [
    (name) => `${name} found the glow first and saved you the dry spot.`,
    (name) => `${name} checks you made it before looking at the glow.`,
  ],
  walk: [
    (name) => `${name} keeps time with your footsteps.`,
    (name) => `${name} knows the way. Still checks you're coming.`,
  ],
};

export function guideInView(scene) {
  const guide = scene?.bugGuide, sprite = scene?.bugMesh;
  if (!guide?.present || !sprite?.mesh.visible || guide.down || guide.balking || scene.bugCarried || scene.covered) return null;
  if (scene.stalker?.present || scene.heesheeNear || scene.tamperer?.present || scene.dash || scene.heldWild ||
      scene.nearestWild()?.tiles < 2.5 || guide.mode === 'someone') return null;

  const { x, z } = guide, distance = Math.hypot(scene.pos.x - x, scene.pos.y - z);
  if (distance < 1 || distance >= scene.scene.fog?.far || !lineOfSight(guide.grid, scene.pos.x, scene.pos.y, x, z)) return null;
  const head = sprite.group.position.y + (sprite.lifesize ? sprite.restY * 2 : 0.83);
  const point = scene.screenOf(x / TILE, z / TILE, head);
  if (!point.front || point.x < 0.06 || point.x > 0.94 || point.y < 0.3 || point.y > 0.78) return null;
  let moment = 'walk';
  if (guide.waiting) {
    if (guide.mode === 'come') moment = 'company';
    else if (guide.mode === 'acid' && Math.hypot(x / TILE - guide.pool.x, z / TILE - guide.pool.y) < 0.75) moment = 'pool';
    else moment = 'wait';
  }
  return { ...point, moment };
}

export class GuideStory {
  constructor(name, rescued, random = Math.random) {
    this.name = name;
    this.rescued = rescued;
    this.random = random;
    this.seen = new Set();
    this.next = 0;
  }

  sample(now, moment) {
    if (!moment) {
      this.quietSince = null;
      this.line = '';
      return '';
    }
    if (this.line && now < this.until) return this.line;
    this.quietSince ??= now;
    if (now - this.quietSince < 3000 || now < this.next || this.seen.size >= 2) return '';
    const kind = this.rescued && !this.seen.size ? 'rescue' : moment;
    if (this.seen.has(kind)) return '';
    const options = moments[kind];
    this.seen.add(kind);
    this.line = options[Math.floor(this.random() * options.length)](this.name);
    this.until = now + 4000;
    this.next = now + 45000;
    return this.line;
  }
}
