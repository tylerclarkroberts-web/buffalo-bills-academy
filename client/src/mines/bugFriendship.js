import { lineOfSight, TILE } from './stalker.js';

// First time down together. Match what the guide is actually doing.
const trust = {
  walk: (name) => `${name} tries a few steps alone. Then matches yours.`,
  wait: (name) => `${name} looks back twice. The second time, it waits for you.`,
  company: (name) => `${name} rests one little claw on your boot. It stays there.`,
  pool: (name) => `${name} waits for your light to meet its glow.`,
};

const affectionate = {
  walk: name => `${name} runs back just to bump your ankle. Then races ahead again.`,
  wait: name => `${name} waves both front feet at you. Nearly falls over.`,
  company: name => `${name} hugs your boot. You’ll have to walk funny for a bit.`,
  pool: name => `${name} pats a dry spot beside it until you come over.`,
};

// Occasionally a familiar gesture means something different after a betrayal.
const reserved = {
  walk: name => `${name} follows a few steps behind.`,
  wait: name => `${name} waits by the wall.`,
  company: name => `${name} sits nearby, facing the lift.`,
  pool: name => `${name} points out the pool and steps back.`,
};

const wary = {
  walk: (name) => `${name} wonders if you're taking it to the fire, too.`,
  wait: (name) => `${name} looks back at you. Then down at your boots.`,
  company: (name) => `${name} comes when called. Just out of reach this time.`,
  pool: (name) => `${name} keeps you between itself and the edge.`,
};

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
    (name) => `${name} stops to count heads. Two.`,
    (name) => `${name} checks that your lamp is still behind it.`,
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
    (name) => `${name} seems pleased to have your shadow for company.`,
    (name) => `${name} knows the way. Still checks you're coming.`,
  ],
};

// A threat or a missing guide interrupts a thought. Turning away does not.
export function quietGuide(scene) {
  const guide = scene?.bugGuide, sprite = scene?.bugMesh;
  if (!guide?.present || !sprite?.mesh.visible || guide.down || guide.balking || scene.bugCarried || scene.covered) return false;
  if (scene.stalker?.present || scene.heesheeNear || scene.tamperer?.present || scene.dash || scene.heldWild ||
      scene.nearestWild()?.tiles < 2.5 || guide.mode === 'someone') return false;
  return true;
}

export function guideInView(scene) {
  if (!quietGuide(scene)) return null;
  const guide = scene.bugGuide, sprite = scene.bugMesh;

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
  return { ...point, moment, distance };
}

export class GuideStory {
  constructor(name, rescued, random = Math.random, trip = null, mood = null) {
    this.name = name;
    this.rescued = rescued;
    this.random = random;
    this.trip = trip;
    this.mood = mood;
    this.seen = new Set();
    this.next = this.nextHeart = 0;
  }

  // Separate thresholds keep a little camera movement from retriggering a
  // greeting. Watch the real guide's movement without changing its orders.
  greeting(now, moment, distance) {
    const stopped = this.previous === 'walk' && moment === 'wait';
    this.previous = moment;
    if (distance >= 1.8 * TILE) this.awaySince ??= now;
    if (distance <= 1.25 * TILE) {
      const away = this.awaySince;
      this.awaySince = null;
      const back = this.met && away != null && now - away >= 2500;
      this.met = true;
      if (away != null) return back ? 'reunion' : 'near';
    }
    return stopped ? 'check' : '';
  }

  sample(now, moment, distance) {
    if (!moment) {
      this.quietSince = this.awaySince = this.previous = null;
      this.line = this.heart = '';
      return '';
    }
    const hello = this.greeting(now, moment, distance);
    if (this.line && now < this.until) return this.line;
    if (this.heart && now < this.heartUntil) return '';
    this.heart = '';
    this.quietSince ??= now;
    if (now - this.quietSince < 3000) return '';

    const kind = this.rescued && !this.seen.size ? 'rescue' : moment;
    if (this.seen.size < (this.mood === 'cold' ? 1 : 2) && now >= this.next && !this.seen.has(kind)) {
      const trip = !this.seen.size && !this.rescued ? this.trip : 0;
      const options = moments[kind];
      this.wary = this.mood === 'cold' && this.random() < .45;
      if (this.wary) this.line = wary[moment](this.name);
      else if (this.mood === 'cold') this.line = reserved[moment](this.name);
      else if (this.mood === 'warm' && !trip && kind !== 'rescue' && this.random() < .6) this.line = affectionate[moment](this.name);
      else if (trip === 1) this.line = trust[moment](this.name);
      else if (trip === 2) this.line = this.name + ' hears a giggle. One eye stays on your pickaxe.';
      else if (trip === 3) this.line = this.name + ' keeps a little blue stone tucked close. You can look.';
      else if (trip === 4) this.line = this.name + ' walks close enough to brush against your boot.';
      else if (trip === 5) this.line = this.name + ' gives your safety line a little tug. Then another.';
      else this.line = options[Math.floor(this.random() * options.length)](this.name);
      this.seen.add(kind);
      this.until = now + Math.max(5000, 1500 + 60 * this.line.length);
      this.next = now + 45000;
      this.nextHeart = this.until + 1000;
      return this.line;
    }
    // Even after the last caption or after the pyramid opens, a guide can
    // still be glad to see you. A parked miner gets no periodic reminders.
    if (hello && now >= this.nextHeart && (this.mood !== 'cold' || (!this.wary && this.random() < .3))) {
      this.heart = hello;
      this.heartUntil = now + 1600;
      this.nextHeart = now + (this.mood === 'warm' ? 10000 : 15000);
    }
    return '';
  }
}
