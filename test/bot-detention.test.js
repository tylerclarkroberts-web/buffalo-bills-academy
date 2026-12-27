// Bot Detention: who gets taken (and who never does), the 423 lockout, the Back Room, Admin controls, and no money moving.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Detention } from '../server/detention.js';
import { RULES, STAGES, puzzle, robotic, stageArt, checkArt } from '../server/engine/detention.js';
import { createApp } from '../server/app.js';

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-detention-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function unit(t, opts = {}) {
  const f = { now: 1_800_000_000_000, dir: tmp(t) };
  f.d = new Detention({ store: new Store(f.dir), now: () => f.now, ...opts });
  f.ann = { id: 'ann', name: 'Ann', bankroll: 500 };
  f.check = () => f.d.doc.evidence.ann?.check;
  f.fail = () => { const c = f.check(); assert.ok(c, 'a check is pending'); return f.d.answerCheck(f.ann, c.id, 'nope'); };
  f.pass = () => { const c = f.check(); return f.d.answerCheck(f.ann, c.id, c.code); };
  return f;
}

test('a person with no automation evidence is never checked, and one miss never detains', (t) => {
  const f = unit(t);
  assert.equal(f.d.status(f.ann).check, null);
  for (let i = 0; i < RULES.paceTrips - 1; i++) f.d.paceTrip(f.ann); // a few impatient double-taps
  f.d.answered(f.ann, 100); // one lucky fast sum
  assert.equal(f.check(), undefined);
  f.d.signal(f.ann, 'flood');
  f.fail();
  assert.equal(f.d.isDetained('ann'), false);
  assert.equal(f.pass().passed, true);
  assert.deepEqual(f.d.doc.evidence.ann.fails, [], 'passing wipes the slate');
  assert.deepEqual(f.d.doc.evidence.ann.signals, []);
});

test('two misses plus strong evidence detains, with a plain-English file, persisted to detention.json', (t) => {
  const f = unit(t);
  f.d.signal(f.ann, 'cadence', '40 taps 180 ms apart');
  f.fail();
  assert.equal(f.d.isDetained('ann'), false);
  assert.equal(f.fail().detention.summary, '2 missed verification checks + sustained robotic action cadence (40 taps 180 ms apart)');
  const saved = JSON.parse(fs.readFileSync(path.join(f.dir, 'detention.json'), 'utf8'));
  assert.ok(saved.active.ann);
  assert.ok(new Detention({ store: new Store(f.dir), now: () => f.now }).isDetained('ann'), 'survives a restart');
});

test('weak evidence needs three misses in a row', (t) => {
  const f = unit(t);
  for (let i = 0; i < RULES.paceTrips; i++) f.d.paceTrip(f.ann);
  f.fail(); f.fail();
  assert.equal(f.d.isDetained('ann'), false);
  f.fail();
  assert.equal(f.d.isDetained('ann'), true);
});

test('old noise fades, unseen checks are not misses, and expiry only counts once shown or hammered', (t) => {
  const f = unit(t);
  f.d.signal(f.ann, 'flood');
  f.d.seenCheck(f.ann, f.check().id);
  f.now += RULES.checkMs + 1; f.d.settle(f.ann);
  assert.equal(f.d.doc.evidence.ann.fails.length, 1, 'shown then ignored is a miss');
  f.now += RULES.unseenMs + 1; f.d.settle(f.ann);
  assert.equal(f.check(), null, 'never shown: dropped');
  assert.equal(f.d.doc.evidence.ann.fails.length, 1);
  f.now += RULES.failMs + RULES.signalMs;
  assert.deepEqual(f.d.record('ann').fails, []);
  assert.deepEqual(f.d.record('ann').signals, []);
});

test('admins are never checked or auto-detained', (t) => {
  const f = unit(t, { exempt: (p) => p.id === 'ann' });
  f.d.signal(f.ann, 'flood'); f.d.signal(f.ann, 'automation');
  assert.equal(f.check(), undefined);
  assert.equal(f.d.isDetained('ann'), false);
});

test('robotic cadence wants metronome timing at human speed', () => {
  const at = (gap) => Array.from({ length: RULES.cadenceSamples + 1 }, (_, i) => i === 0 ? 0 : gap(i)).reduce((a, g) => [...a, (a.at(-1) ?? 0) + g], []);
  assert.ok(robotic(at((i) => 180 + (i % 2))));
  assert.equal(robotic(at((i) => 400 + ((i * 97) % 300))), null, 'a person');
  assert.equal(robotic(at(() => 0)), null, 'a frozen clock is not a tapper');
  assert.equal(robotic([1, 2, 3]), null);
});

test('clues are per incident and drawn as strokes, never as text', () => {
  const keys = new Set(Array.from({ length: 20 }, (_, i) => puzzle(`seed-${i}`).keypad));
  assert.ok(keys.size > 10);
  assert.notEqual(puzzle('a', { keypad: 1 }).order.join() + puzzle('a', { keypad: 1 }).keypad, puzzle('a').order.join() + puzzle('a').keypad);
  const p = puzzle('a');
  for (const svg of [checkArt('1234', 'a'), ...['monitor', 'diagram', 'memo', 'stickers'].map((k) => stageArt(k, 'a', {}, p))]) assert.ok(!/<text|data-/.test(svg));
});

// ---------------- over HTTP ----------------
async function adminServer(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-detention-')); // removed after shutdown has saved
  fs.writeFileSync(path.join(dir, 'admins.json'), '[]');
  const env = { ADMIN_PLAYER_IDS: '' };
  const boot = () => createApp({ dataDir: dir, staticDir: path.join(dir, 'none'), devLogin: true, env });
  let ctx = boot(), srv;
  const listen = async () => { srv = ctx.app.listen(0); await new Promise((r) => srv.once('listening', r)); };
  await listen();
  const stop = () => { ctx.shutdown(); srv.close(); };
  t.after(() => { stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const call = async (who, method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${srv.address().port}${url}`, { method, headers: { 'content-type': 'application/json', connection: 'close', ...(who ? { cookie: who.cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  };
  const signIn = async (name) => {
    const who = { cookie: (await call(null, 'POST', '/auth/dev', { name, email: `${name}@example.com` })).cookie };
    who.id = (await call(who, 'GET', '/api/me')).body.id;
    return who;
  };
  const boss = await signIn('Boss'), ann = await signIn('Ann');
  fs.writeFileSync(path.join(dir, 'admins.json'), JSON.stringify([boss.id]));
  stop(); ctx = boot(); await listen(); // the admin list is read at boot
  return { dir, get ctx() { return ctx; }, call, boss, ann };
}

const money = (ctx, id) => { const p = ctx.service.store.players[id]; return JSON.stringify({ bankroll: p.bankroll, txns: p.txns, holdings: p.holdings }); };
/** Walks the whole room using the server's own seed (a person reads the pictures). */
async function escape(s, who, { wrongFirst = false } = {}) {
  const d = s.ctx.detention;
  d.rules = { ...RULES, stageMs: 0, retryMs: 0 };
  let inc = d.incident(who.id);
  await s.call(who, 'POST', '/api/detention/escort-seen', { incidentId: inc.id });
  for (const stage of STAGES) {
    if (wrongFirst) {
      const bad = await s.call(who, 'POST', '/api/detention/stage', { incidentId: inc.id, stage, answer: stage === 'breakers' ? [] : 'xxxx' });
      assert.equal(bad.body.correct, false);
    }
    const answer = puzzle(inc.seed, inc.gen)[stage];
    const ok = await s.call(who, 'POST', '/api/detention/stage', { incidentId: inc.id, stage, answer });
    assert.equal(ok.body.correct, true, stage);
    assert.ok(!JSON.stringify(ok.body).includes(inc.seed), 'the seed never leaves the server');
  }
  return s.call(who, 'POST', '/api/detention/escape', { incidentId: inc.id });
}

test('detained: every play write is 423, me and the Back Room work, the escape restores play, no money moves', async (t) => {
  const s = await adminServer(t);
  const { ann, call } = s;
  const before = money(s.ctx, ann.id);
  const d = s.ctx.detention, player = s.ctx.service.store.players[ann.id];
  d.signal(player, 'flood');
  const held = await call(ann, 'POST', '/api/slots/spin', { bet: 1 });
  assert.equal(held.status, 428);
  assert.equal(held.body.code, 'human_check');
  for (let i = 0; i < 2; i++) {
    const c = (await call(ann, 'GET', '/api/detention/status')).body.check;
    assert.match(c.image, /^data:image\/png;base64,/);
    assert.equal(c.code, undefined);
    await call(ann, 'POST', '/api/detention/check/answer', { id: c.id, answer: 'no' });
  }
  assert.ok(d.isDetained(ann.id));
  for (const url of ['/api/slots/spin', '/api/slots/hobbit-hole/spin', '/api/mines/start', '/api/mines/probe', '/api/bj/tables', '/api/tables', '/api/tables/ABCD/action', '/api/valley/enter', '/api/open-games/join-all', '/api/barn/partner', '/api/poker-status/claim', '/api/promptness/spin', '/api/fawn/claim']) {
    const r = await call(ann, 'POST', url, {});
    assert.equal(r.status, 423, url);
    assert.equal(r.body.error, 'detained');
  }
  assert.equal((await call(ann, 'PATCH', '/api/me', { name: 'Not Ann' })).status, 423);
  const me = await call(ann, 'GET', '/api/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.detention.escortSeen, false);
  const room = (await call(ann, 'GET', '/api/detention/status')).body.detention;
  assert.equal(room.images.memo, undefined, 'later clues stay locked away');
  assert.equal((await call(ann, 'POST', '/api/detention/escape', { incidentId: room.id })).status, 409);
  assert.equal((await call(ann, 'POST', '/api/detention/stage', { incidentId: room.id, stage: 'keypad', answer: '0000' })).status, 409);
  const out = await escape(s, ann, { wrongFirst: true });
  assert.equal(out.status, 200);
  assert.equal(d.isDetained(ann.id), false);
  assert.deepEqual(d.doc.history.map((h) => h.type), ['detained', 'escaped']);
  assert.deepEqual(d.doc.evidence[ann.id].fails, []);
  assert.equal(money(s.ctx, ann.id), before);
  assert.notEqual((await call(ann, 'POST', '/api/bj/tables', {})).status, 423);
});

test('the Back Room has a minimum pace and re-keys a lock after five wrong tries', (t) => {
  const f = unit(t);
  const inc = f.d.detain(f.ann, { summary: 'test', by: 'x' });
  assert.throws(() => f.d.stage(f.ann, inc.id, 'cabinet', puzzle(inc.seed).cabinet), /Slow down/);
  for (let i = 0; i < RULES.wrongLimit; i++) { f.now += RULES.stageMs; assert.equal(f.d.stage(f.ann, inc.id, 'cabinet', 'xxxx').correct, false); }
  assert.equal(inc.gen.cabinet, 1);
  assert.throws(() => f.d.stage(f.ann, inc.id, 'cabinet', puzzle(inc.seed, inc.gen).cabinet), /jammed/);
  f.now += RULES.lockoutMs;
  assert.equal(f.d.stage(f.ann, inc.id, 'cabinet', puzzle(inc.seed, inc.gen).cabinet).correct, true);
});

test('admin: non-admins get 403; detain, release and self-test preview work and move no money', async (t) => {
  const s = await adminServer(t);
  const { boss, ann, call } = s;
  const before = money(s.ctx, ann.id) + money(s.ctx, boss.id);
  for (const [method, url] of [['GET', '/api/admin/detention'], ['POST', '/api/admin/detention/detain'], ['POST', '/api/admin/detention/release'], ['POST', '/api/admin/detention/preview'], ['POST', '/api/detention/preview/exit']]) {
    assert.equal((await call(ann, method, url, method === 'POST' ? {} : undefined)).status, 403, url);
  }
  assert.equal((await call(boss, 'POST', '/api/admin/detention/detain', { playerId: boss.id, reason: 'oops' })).status, 400);
  const held = await call(boss, 'POST', '/api/admin/detention/detain', { playerId: ann.id, reason: 'Caught counting with a toaster' });
  assert.equal(held.body.detained[0].summary, 'Caught counting with a toaster');
  assert.equal((await call(ann, 'POST', '/api/slots/spin', {})).status, 423);
  assert.equal((await call(ann, 'POST', '/api/detention/preview/exit', {})).status, 403);
  assert.equal((await call(boss, 'POST', '/api/admin/detention/release', { playerId: ann.id })).body.detained.length, 0);
  assert.notEqual((await call(ann, 'POST', '/api/slots/end', {})).status, 423);
  const preview = await call(boss, 'POST', '/api/admin/detention/preview', {});
  assert.equal(preview.body.detention.preview, true);
  assert.equal((await call(boss, 'POST', '/api/slots/spin', {})).status, 423);
  assert.equal((await call(boss, 'POST', '/api/detention/preview/exit', {})).body.detention, null);
  assert.equal(money(s.ctx, ann.id) + money(s.ctx, boss.id), before);
});
