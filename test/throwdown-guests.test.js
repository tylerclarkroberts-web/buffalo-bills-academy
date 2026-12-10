// Thorax Throwdown's guest roster beyond Joe: Ratjar (the lobby faun), The Foreman, Nosferstu, the Heeshee Mazode, and
// Guntrad twice (Pit Boss and Zero Suit). Each is one entry in server/throwdown/fighters.js with its own numbers, moves
// and signature special, plays a full CPU match, and shows its full name everywhere the game names a fighter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as E from '../server/throwdown/engine.js';
import { GUESTS, GUEST_BY_ID } from '../server/throwdown/fighters.js';
import { card, Throwdown } from '../server/throwdown/index.js';

const ROOT = new URL('..', import.meta.url).pathname;
const NEW = { ratjar: 'Ratjar', 'the-foreman': 'The Foreman', nosferstu: 'Nosferstu', 'heeshee-mazode': 'Heeshee Mazode', 'pit-boss-guntrad': 'Pit Boss Guntrad', 'zero-suit-guntrad': 'Zero Suit Guntrad' };
const SIGNATURE = { ratjar: ['nspec', 'Parcel toss'], 'the-foreman': ['nspec', "You're fired!"], nosferstu: ['nspec', 'Hollow stare'], 'heeshee-mazode': ['sspec', 'Steal lunge'], 'pit-boss-guntrad': ['nspec', 'Deal'], 'zero-suit-guntrad': ['sspec', 'Plasma whip'] };
const idle = { x: 0, y: 0 };
const run = (w, n, fn = () => [idle, idle]) => { for (let k = 0; k < n && !w.over; k++) E.step(w, fn(k)); return w; };
const place = (f, o) => Object.assign(f, { vx: 0, vy: 0, kvx: 0, kvy: 0, state: 'idle', grounded: true, plat: null, t: 0, move: null, invuln: 0, hitstun: 0, ...o });
const duel = (sp, foe = 'solenopsis') => run(E.createWorld({ stage: 'shaft', stocks: 3, seed: 5, fighters: [{ sp }, { sp: foe }] }), 100);

test('every new guest has its full name on its spec, its card, the roster and as a CPU', () => {
  const td = new Throwdown({ store: { loadDoc: (_, d) => d, saveDoc: () => {} } });
  const roster = td.view({ id: 'p-test' }).roster;
  for (const [id, name] of Object.entries(NEW)) {
    assert.ok(GUEST_BY_ID[id], `${id} is one entry in fighters.js`);
    assert.equal(E.fighterSpec(id).name, name);
    assert.equal(card(id).name, name); assert.ok(card(id).guest);
    assert.equal(roster.find((r) => r.sp === id)?.name, name, `${name} on the select screen`);
    const w = E.createWorld({ stage: 'hayloft', stocks: 1, seed: 1, fighters: [{ sp: 'lamprima' }, { sp: id, cpu: true }] });
    assert.equal(w.fighters[1].name, name, `${name} as a CPU`);
  }
  assert.equal(E.FIGHTER_IDS.slice(0, GUESTS.length).join(), GUESTS.map((g) => g.id).join(), 'guests lead "All bugs"');
  assert.equal(new Set(E.FIGHTER_IDS).size, E.FIGHTER_IDS.length, 'no id clashes with a barn species');
});

test('each has a distinct moveset and its own signature special', () => {
  const kits = new Set();
  for (const id of Object.keys(NEW)) {
    const g = GUEST_BY_ID[id], [move, label] = SIGNATURE[id];
    assert.equal(g.names[move], label, `${id}: signature ${label}`);
    assert.ok(card(id).moves.includes(label), `${id}: the card lists ${label}`);
    for (const m of Object.keys(g.kit)) assert.ok(E.MOVES[m], `${id}: ${m} is a real move`);
    kits.add(JSON.stringify(g.kit));
  }
  assert.equal(kits.size, Object.keys(NEW).length, 'no two share a kit');
  assert.equal(E.MOVES.nspec.dmg, 6, 'guest kits never leak into the shared moves');
});

test('Ratjar is nimble and light: lighter and faster than a typical bug, three jumps, and his parcel hits harder than spit', () => {
  const r = E.fighterSpec('ratjar'), ant = E.fighterSpec('solenopsis');
  assert.ok(r.weight < ant.weight && r.run > ant.run && r.jumps === 2);
  const w = duel('ratjar'); const [a, b] = w.fighters;
  place(a, { x: -2, face: 1 }); place(b, { x: 1 });
  run(w, 1, () => [{ ...idle, special: true }, idle]);
  run(w, 40);
  assert.ok(b.pct >= E.MOVES.nspec.dmg * r.dmgMul + 2, `parcel (${b.pct.toFixed(1)}%) beats a spit`);
});

test('The Foreman yells both ways at once and armors through a jab; Nosferstu\'s stare drifts far', () => {
  const w = duel('the-foreman'); const [f, a] = w.fighters;
  place(f, { x: 0, face: 1 }); place(a, { x: -1.1, face: 1 });
  run(w, 1, () => [{ ...idle, special: true }, idle]);
  run(w, 8, (k) => [idle, { ...idle, attack: k === 1 }]);
  assert.equal(f.state, 'attack', 'armored through the wind-up');
  run(w, 30);
  assert.ok(a.pct > 12, `the yell lands behind him (${a.pct.toFixed(1)}%)`);
  const n = duel('nosferstu'); const [v] = n.fighters;
  place(v, { x: -3, face: 1 }); place(n.fighters[1], { x: 6 });
  run(n, 1, () => [{ ...idle, special: true }, idle]); run(n, 14);
  assert.ok(n.projectiles.length === 1 && n.projectiles[0].life > 90, 'a slow cloud that lingers');
});

test('Zero Suit Guntrad is lighter and faster than Pit Boss Guntrad, with the longer reach', () => {
  const pb = E.fighterSpec('pit-boss-guntrad'), zs = E.fighterSpec('zero-suit-guntrad');
  assert.ok(zs.weight < pb.weight && zs.run > pb.run && zs.air > pb.air && zs.jumps > pb.jumps);
  const reach = (s) => Math.max(...Object.values(s.kit).flatMap((m) => (m.hb || []).map((h) => Math.abs(h.x) + h.r)));
  assert.ok(reach(zs) > reach(pb));
});

test('every new guest plays a full CPU match to the end', () => {
  for (const id of Object.keys(NEW)) {
    const m = E.createWorld({ stage: 'hayloft', stocks: 1, seed: 11, fighters: [{ sp: id, cpu: true }, { sp: 'lamprima', cpu: true }] });
    for (let k = 0; k < 60 * 60 * 5 + 600 && !m.over; k++) E.step(m, [E.cpuInput(m, 0, 3), E.cpuInput(m, 1, 2)]);
    assert.ok(m.over, `${id} finished`);
  }
});

test('their art: models already in the game, the lobby faun photo, and Guntrad wearing the unchanged dealer picture', () => {
  assert.equal(GUEST_BY_ID.ratjar.look.sprite.src, '/fawn/tumnus.png');
  assert.ok(fs.existsSync(new URL('../client/public/fawn/tumnus.png', import.meta.url)), 'the faun photo the lobby uses');
  for (const [id, model] of [['the-foreman', 'foreman'], ['nosferstu', 'visitor'], ['heeshee-mazode', 'heeshee']]) assert.equal(GUEST_BY_ID[id].look.model.name, model);
  for (const id of ['pit-boss-guntrad', 'zero-suit-guntrad']) {
    const S = GUEST_BY_ID[id].look.sprite;
    assert.equal(S.draw, 'guntrad'); assert.match(S.face, /^\/api\/dealer\.png/);
    for (const part of ['legs', 'torso', 'sleeves']) assert.ok(S.outfit[part], `${id} has a ${part}`);
  }
  assert.ok(GUEST_BY_ID['pit-boss-guntrad'].look.sprite.outfit.bow, 'the pit boss bow tie');
  // Guntrad's face is never changed: the dealer picture is the same file, byte for byte
  const dealer = new URL('../server/assets/dealer.png', import.meta.url);
  if (fs.existsSync(dealer)) assert.ok(createHash('sha256').update(fs.readFileSync(dealer)).digest('hex').startsWith('35ec9f29'));
  try { // no new picture of Guntrad (or anyone) came in with these fighters
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    assert.deepEqual(tracked.filter((f) => /guntrad|zero-?suit|pit-?boss/i.test(f) && /\.(png|jpe?g|webp)$/i.test(f)), []);
  } catch (e) { if (e.code === 'ENOENT' || /not a git repository/.test(String(e.stderr))) return; throw e; }
});

test('Zero Suit Guntrad: bare skin-tone body, with a heavy pixel-mosaic censor patch fixed to his body in every pose state', async () => {
  const { censorRect, POSES, leanOf, loadGuestArt } = await import('../client/src/throwdown/guestArt.js');
  const zs = GUEST_BY_ID['zero-suit-guntrad'].look.sprite, pb = GUEST_BY_ID['pit-boss-guntrad'].look.sprite;
  // a bare body: every part is one skin tone, no suit colour or stripe
  const parts = Object.values(zs.outfit);
  assert.ok(parts.length >= 4 && new Set(parts).size === 1 && /^#d6a986$/i.test(parts[0]), 'skin-tone body');
  assert.equal(pb.censor, undefined, 'the pit boss keeps his vest');
  // the patch covers the groin: centred on the hips where the legs meet the torso, wider than the hips, tall enough
  const R = censorRect(zs);
  assert.ok(R, 'has a censor patch');
  const [w, h] = zs.size.idle, cx = (R.x + R.w / 2) / w, cy = (R.y + R.h / 2) / h;
  assert.ok(Math.abs(cx - 0.5) < 0.01, 'centred across the body');
  assert.ok(cy >= 0.56 && cy <= 0.64, `at the groin (${cy.toFixed(2)} of his height)`);
  assert.ok(R.w / w >= 0.24 && R.h / h >= 0.12, 'generous cover');
  assert.ok(R.x > 0.3 * w && R.x + R.w < 0.7 * w && R.y + R.h < 0.75 * h, 'inside the body');
  assert.ok(R.block <= 16 && R.w / R.block >= 5 && R.h / R.block >= 4, 'a heavy mosaic of chunky blocks');
  // every pose state (idle, punch, jump, hurt, and the attack/hold/hitstun/ledge states they stand for) uses the one image
  // the patch is painted on, so the patch is always there and in the same place on him
  assert.deepEqual(POSES, ['idle', 'punch', 'jump', 'hurt']);
  const art = await loadGuestArt('zero-suit-guntrad');
  for (const pose of POSES) {
    assert.deepEqual(art.poses[pose], art.poses.idle, `${pose}: the same image as idle`);
    assert.ok(Number.isFinite(leanOf(zs, pose)), `${pose}: lean is a number`);
    assert.deepEqual(censorRect(zs), R, `${pose}: the patch is fixed to the body`);
  }
  // the portrait crop is his head, so the select screen shows the face, not the patch
  assert.ok(zs.portrait[1] + zs.portrait[3] < R.y, 'portrait is above the patch');
});

test('Zero Suit Guntrad shares Pit Boss Guntrad\'s unchanged face from the dealer picture', () => {
  const zs = GUEST_BY_ID['zero-suit-guntrad'].look.sprite, pb = GUEST_BY_ID['pit-boss-guntrad'].look.sprite;
  assert.equal(zs.face, pb.face); assert.deepEqual(zs.faceCrop, pb.faceCrop);
  const dealer = new URL('../server/assets/dealer.png', import.meta.url);
  if (fs.existsSync(dealer)) assert.ok(createHash('sha256').update(fs.readFileSync(dealer)).digest('hex').startsWith('35ec9f29'));
});
