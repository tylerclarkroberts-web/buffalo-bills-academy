// La Bufadora: the rocky blowhole at the south mouth of the creek. The server keeps one shared clock so everyone
// hears the rumble, then the same geyser; a player standing on it is launched and comes down with no fall damage.
// The /elhalo/dev/bufadora hook is for the local dev server only (404 in production).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Scene } from 'three';
import { buildBufadora } from '../client/src/mines/elhalo/bufadora.js';
import { winterFloor, iceAt } from '../server/elhalo/winter.js';
import { Match } from '../server/elhalo/match.js';
import { BUFADORA, creekWaterY, creekX, waterAt, terrain, groundAt, RADIO, rng as seeded } from '../server/elhalo/map.js';
import { BUFADORA_RULES as BF } from '../server/elhalo/rules.js';
import { createApp } from '../server/app.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function setup(names = ['t', 'j'], seed = 7, { lobby = false } = {}) {
  const m = new Match({ rnd: seeded(seed) });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  if (!lobby) { assert.equal(m.phase, 'lobby'); assert.ok(m.begin(names[0]).ok); }
  m.emptyWave = true; m.calm = true;
  return m;
}
const put = (m, id, x, z, y) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = y !== undefined ? y : groundAt(x, z, 50); p.groundY = p.y; p.airT = 0; p.hist = []; return p; };
const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
const evs = (m, k) => { const s = m.snapshot(); return s.ev.filter((e) => e[0] === k); };

test('the first blow is one minute after the match leaves the lobby, with a rumble a few seconds before', () => {
  const m = setup();
  m.snapshot(); // drop 'go' / countdown events
  assert.equal(m.bfPh, 'idle');
  assert.ok(Math.abs(m.bufNext - BF.period) < 1e-6);
  run(m, BF.period - BF.warn - 0.2);
  assert.equal(m.bfPh, 'idle');
  assert.equal(m.snapshot().bf, 0);
  run(m, 0.3);
  assert.equal(m.bfPh, 'warn');
  const warn = evs(m, 'bfw');
  assert.equal(warn.length, 1);
  const sWarn = m.snapshot();
  assert.ok(Array.isArray(sWarn.bf) && sWarn.bf[0] === 0, 'warn: not blowing yet');
  assert.ok(sWarn.bf[1] <= BF.warn && sWarn.bf[1] > BF.warn - 1);
  run(m, BF.warn);
  assert.equal(m.bfPh, 'blow');
  const blow = evs(m, 'bfb');
  assert.equal(blow.length, 1);
  const sBlow = m.snapshot();
  assert.ok(sBlow.bf[0] === 1 && sBlow.bf[1] > 0 && sBlow.bf[1] <= BF.blast);
  run(m, BF.blast + 0.2);
  assert.equal(m.bfPh, 'idle');
  assert.equal(m.snapshot().bf, 0);
  // next one is another minute out
  assert.ok(Math.abs(m.bufNext - 2 * BF.period) < 0.5);
});

test('everyone sees the same clock: two players get one shared snapshot', () => {
  const m = setup(['t', 'j']);
  m.triggerBufadora();
  const a = m.snapshot(), b = m.snapshot({ events: false });
  assert.deepEqual(a.bf, b.bf);
  assert.equal(a.bf[0], 0);
  assert.ok(Math.abs(a.bf[1] - BF.warn) < 0.15);
});

test('a player standing on or over the hole is launched very high and lands with no fall damage', () => {
  const m = setup(['t']);
  const p = put(m, 't', BUFADORA.x, BUFADORA.z);
  const hp = p.P.health, sh = p.P.shield;
  m.triggerBufadora();
  run(m, BF.warn + 0.05);
  assert.equal(p.launched, true);
  const launch = evs(m, 'bfl');
  assert.equal(launch.length, 1);
  assert.equal(launch[0][1], 't');
  assert.equal(launch[0][2], BF.launchVy);

  let y = p.y, vy = BF.launchVy, maxY = y, dt = 0.05;
  for (let i = 0; i < 120; i++) {
    vy -= 16 * dt;
    y += vy * dt;
    const g = groundAt(p.x, p.z, y);
    if (y < g) y = g;
    m.move(p, p.x, y, p.z, dt);
    maxY = Math.max(maxY, p.y);
    m.tick(dt);
    if (!p.launched && p.y <= g + 0.4) break;
  }
  assert.ok(maxY > 44, `peaked at ${maxY.toFixed(1)} m`);
  assert.equal(p.P.health, hp, 'no fall damage (health)');
  assert.equal(p.P.shield, sh, 'no fall damage (shield)');
  assert.equal(p.state, 'alive');
  assert.equal(p.launched, false, 'cleared once they land');
  const g = groundAt(p.x, p.z, p.y);
  assert.ok(p.y <= g + 0.4, 'back on the ground');
});

test('the spring is still liquid beside the frozen river and only the throat launches players', () => {
  const {x,z} = BUFADORA;
  const y = creekWaterY(z);
  assert.ok(x>creekX(z)+4);
  assert.ok(iceAt(creekX(z),z,y));
  for(const u of [x-3,x,x+3]) {
    assert.equal(waterAt(u,z),y);
    assert.ok(!iceAt(u,z,y));
    assert.equal(winterFloor(true,groundAt,u,z,50),terrain(u,z));
  }
  assert.equal(waterAt(x+5,z),null);
  const m = setup();
  const visitor = put(m,'t',x+3,z);
  m.triggerBufadora();
  run(m,BF.warn+.1);
  assert.ok(!visitor.launched);
});

test('a jet rider clears fort edges and lands on the radio roof, fort deck and mansion', () => {
  for (const [x,z,expected] of [[1.6,49.6,RADIO.y+RADIO.h+.35],[-2,51,RADIO.y-.34],[-11,30,6.55]]) {
    const m = setup(['t']);
    const p = put(m,'t',BUFADORA.x,BUFADORA.z);
    m.triggerBufadora();
    run(m,BF.warn+.05);
    p.corr = null;
    const dt=.05;
    let vy=BF.launchVy;
    for(let i=0;i<120 && p.launched;i++) {
      const u=Math.min(1,5.4*dt/Math.max(.001,Math.hypot(x-p.x,z-p.z)));
      const nx=p.x+(x-p.x)*u, nz=p.z+(z-p.z)*u;
      vy-=15.2*dt;
      const y=Math.max(p.y+vy*dt,m.ground(nx,nz,p.y));
      m.t+=dt;
      m.move(p,nx,y,nz,dt);
      assert.equal(p.corr,null);
    }
    assert.equal(p.launched,false);
    assert.ok(Math.abs(p.y-expected)<.001 && Math.hypot(p.x-x,p.z-z)<.01);
    m.move(p,x+.15,p.y,z,dt);
    assert.equal(p.corr,null);
    assert.equal(p.x,x+.15);
  }
});

test('only players on or just above the hole are launched; a jeep rider is left alone', () => {
  const m = setup(['t', 'j', 'k']);
  const g = groundAt(BUFADORA.x, BUFADORA.z, 50);
  const on = put(m, 't', BUFADORA.x, BUFADORA.z, g + 2.2); // a jump: still "over" it
  const far = put(m, 'j', 0, 0);
  const high = put(m, 'k', BUFADORA.x, BUFADORA.z, g + 5.2);
  m.triggerBufadora();
  run(m, BF.warn + 0.05);
  assert.equal(on.launched, true, 'standing / jumping over it');
  assert.equal(far.launched, undefined, 'far away');
  assert.equal(high.launched, undefined, 'well above the column does not count');
  evs(m, 'bfl'); // drain

  // someone sitting in EL TORO on the hole stays put
  const rider = put(m, 'j', BUFADORA.x, BUFADORA.z);
  rider.seat = 'd';
  rider.launched = false;
  m.bufNext = m.t + 0.05;
  m.bfPh = 'idle';
  run(m, 0.2);
  assert.equal(rider.launched, false, 'jeep rider is not launched');
});

test('grounded enemies on the hole are knocked skyward; flyers are not', () => {
  const m = setup(['t']);
  put(m, 't', 0, 0);
  const g = m.spawn('luchador');
  g.x = BUFADORA.x; g.z = BUFADORA.z; g.y = groundAt(g.x, g.z, 50); g.spd = 0; g.hist = [];
  const fly = m.spawn('lechuza');
  fly.x = BUFADORA.x; fly.z = BUFADORA.z; fly.y = groundAt(fly.x, fly.z, 50) + (fly.st.fly?.cruise || 4); fly.spd = 0; fly.hist = [];
  m.triggerBufadora();
  run(m, BF.warn + 0.05);
  const up = evs(m, 'bfe');
  assert.ok(up.some((e) => e[1] === g.id && e[2] === BF.enemyVy));
  assert.ok(!up.some((e) => e[1] === fly.id), 'a lechuza already flies');
  assert.ok(g.blowVy > 10, 'still rising or just launched');
  assert.ok(!fly.blowVy);

  let maxY = g.y;
  for (let i = 0; i < 80; i++) { m.tick(0.05); maxY = Math.max(maxY, g.y); }
  assert.ok(maxY > 14, `enemy peaked at ${maxY.toFixed(1)} m`);
  assert.ok(!g.dead, 'the landing does not kill them');
  assert.ok(!g.blowVy, 'back on the ground');
  const floor = groundAt(g.x, g.z, g.y);
  assert.ok(g.y <= floor + 0.4);
});

test('the dev hook starts the warning immediately; production always 404s', { timeout: 20000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bf-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bf-static-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>El Halo</title><div id="app">app</div>');
  fs.mkdirSync(path.join(staticDir, 'elhalo'));
  fs.writeFileSync(path.join(staticDir, 'elhalo', 'thumb.webp'), 'webp');
  t.after(() => { fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });

  async function boot(devLogin) {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bf-app-'));
    const { app, service, elhalo } = createApp({ dataDir: data, staticDir, env: { ...process.env, ELHALO_TICK_MS: '50' }, devLogin });
    const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
    t.after(async () => { elhalo?.shutdown(); service.shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(data, { recursive: true, force: true }); });
    const port = server.address().port;
    const origin = `http://127.0.0.1:${port}`;
    return { origin, elhalo };
  }

  const prod = await boot(false);
  const r404 = await fetch(prod.origin + '/api/elhalo/dev/bufadora', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r404.status, 404, 'no hook in production, even signed out');
  // signed in, still 404 (and never 401 — the route must not leak that it exists)
  const made = await fetch(prod.origin + '/api/players', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Tyler' }) });
  const body = await made.json();
  const r404in = await fetch(prod.origin + '/api/elhalo/dev/bufadora', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${body.token}` }, body: '{}' });
  assert.equal(r404in.status, 404);
  const rTest = await fetch(prod.origin + '/api/elhalo/test', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${body.token}` }, body: JSON.stringify({ bufadora: true }) });
  assert.equal(rTest.status, 404);

  const srcApp = src('server/app.js');
  assert.match(srcApp, /app\.get\(\['\/elhalo', '\/elhalo\/'\]/);
  const page = await fetch(prod.origin + '/elhalo', { redirect: 'manual' });
  assert.equal(page.status, 200, '/elhalo is the game, not a 301 to /elhalo/');
  assert.equal(page.headers.get('location'), null);
  const html = await page.text();
  assert.match(html, /El Halo|id="app"/);
  const slash = await fetch(prod.origin + '/elhalo/', { redirect: 'manual' });
  assert.equal(slash.status, 200);
  const thumb = await fetch(prod.origin + '/elhalo/thumb.webp', { redirect: 'manual' });
  assert.equal(thumb.status, 200, 'the lobby thumb under /elhalo/ is still a static file');

  const dev = await boot(true);
  const mk = await fetch(dev.origin + '/api/players', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Tyler' }) });
  const ty = await mk.json();
  const auth = { 'content-type': 'application/json', authorization: `Bearer ${ty.token}` };
  await fetch(dev.origin + '/api/elhalo/join', { method: 'POST', headers: auth, body: '{}' });
  const ok = await fetch(dev.origin + '/api/elhalo/dev/bufadora', { method: 'POST', headers: auth, body: '{}' });
  assert.equal(ok.status, 200);
  const payload = await ok.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.in, BF.warn);
  assert.equal(dev.elhalo.match.bfPh, 'warn');
});

test('the lip, late arrivals and fading pressure give only one impulse per eruption', () => {
  const m = setup(['t','j','k']);
  const { x,z,r } = BUFADORA;
  const p = put(m,'t',x+r,z);
  put(m,'j',0,0);
  put(m,'k',0,0);
  m.triggerBufadora();
  run(m,BF.warn+.05,.05);
  const [edge] = evs(m,'bfl');
  assert.ok(edge[2] > 0 && edge[2] < BF.launchVy);
  m.move(p,p.x,p.y,p.z,.05);
  assert.ok(p.launched, 'a stale grounded input cannot cancel liftoff');
  put(m,'j',x,z);
  run(m,.5,.05);
  assert.deepEqual(evs(m,'bfl'), [['bfl','j',BF.launchVy]]);
  run(m,BF.blast-.85,.05);
  put(m,'k',x,z);
  run(m,.1,.05);
  const [tail] = evs(m,'bfl');
  assert.equal(tail[1], 'k');
  assert.ok(tail[2] > 0 && tail[2] < BF.launchVy);
  run(m,1);
  for (const player of m.alive()) assert.equal(player.launches,1);
  assert.equal(evs(m,'bfl').length,0);
});

test('the plume rises from water, breaks up and drains on the shared clock', () => {
  for (const options of [{}, {lowEnd:true}, {reduceMotion:true}]) {
    const vent = buildBufadora(new Scene(), options);
    const {jet, spray, basin} = vent;
    const height = () => {
      jet.geometry.computeBoundingBox();
      return jet.geometry.boundingBox.max.y;
    };
    assert.ok(!jet.visible && !spray.visible);
    vent.tick('warn',1,3,vent.y+1);
    assert.ok(!jet.visible && basin.position.y > 1);
    assert.equal(spray.visible, !options.reduceMotion);
    vent.tick('blow',BF.blast-.05,4.05);
    assert.ok(jet.visible && height() < 2);
    vent.tick('blow',1,5.4);
    const peak = height();
    assert.ok(peak > 33 && peak < 45);
    vent.tick('blow',.05,6.35);
    assert.ok(height() < 2);
    vent.tick('blow',1,5.4);
    assert.equal(height(),peak, 'joining mid-blast gives the same shape');
    vent.tick('idle',0,7);
    assert.ok(!jet.visible && !spray.visible);
  }
});

test('grenades in the basin boil it once before a doubled jet, passing overhead does not', () => {
  const m = setup();
  const {x,z} = BUFADORA;
  const drop = (height, kind) => {
    m.nades.push({ x,z,y:creekWaterY(z)+height, kind, vx:0,vy:-2,vz:0, age:0,fuse:2 });
    m.projectiles(.05);
  };
  drop(5,'frag');
  assert.equal(m.bfPh,'idle');
  drop(.18,'frag');
  assert.equal(m.bfPh,'warn');
  const due = m.bufNext;
  run(m,.2);
  drop(.18,'sticky');
  assert.equal(m.bufNext,due);
  run(m,BF.warn);
  assert.equal(m.bfPh,'blow');
  assert.ok(Math.abs(m.bfUntil-due-4.8)<.15);
});
