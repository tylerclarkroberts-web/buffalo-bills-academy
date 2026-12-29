import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../server/app.js';
import { AutoSpin, AUTO_INTERVAL_MS, defaultAutoSettings, markSlotRequest } from '../client/src/slots/autoSpin.js';
import { SLOTS, cryptoRng } from '../server/slots/index.js';
import * as H from '../server/slots/hobbitHoleMath.js';
import * as S from '../server/slots/math.js';

const cents = (n) => Math.round(n * 100) / 100;
const cache = new Map();
function outcome(machine, kind) {
  const key = machine + kind;
  if (!cache.has(key)) {
    const M = machine === 'hobbit' ? H : S;
    for (let i = 0; i < 200000; i++) {
      const r = M.spin(cryptoRng, M.M);
      const plain = !(r.cheapRent || r.fiveInOneBed || r.toot || r.stash || r.free);
      const ok = kind === 'loss' ? plain && r.x === 0
        : kind === 'small' ? plain && r.x > 0 && r.x < 3
        : kind === 'bonus' ? !!(r.cheapRent || r.free)
        : typeof kind === 'number' ? !r.cheapRent && !r.free && r.x >= kind && r.x < kind * 2
        : false;
      if (ok) { cache.set(key, r); break; }
    }
  }
  assert.ok(cache.has(key), 'found ' + key);
  return structuredClone(cache.get(key));
}

async function fixture(machine = 'hobbit') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-auto-slots-'));
  let now = Date.parse('2026-12-29T20:00:00Z');
  const created = createApp({ dataDir: dir, now: () => now, devLogin: true, env: { NODE_ENV: 'test', BJ_TICK_MS: '0', SLOTS_TEST_JACKPOT: 'off', SLOTS_TEST_SECRET: 'off', SHOP_TEST_CASH: '1' } });
  const server = http.createServer(created.app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const login = await fetch(base + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Auto Tester', email: 'auto@example.com' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const requests = [];
  const endpoint = machine === 'hobbit' ? '/slots/hobbit-hole' : '/slots';
  const spinUrl = endpoint === '/slots' ? '/slots/spin' : endpoint + '/spin';
  async function req(method, url, body, auth = true) {
    const res = await fetch(base + '/api' + url, {
      method, headers: { 'content-type': 'application/json', ...(auth ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.error || 'failed'), { status: res.status });
    return data;
  }
  await req('POST', '/dev/cash', { to: 1000 });
  const game = machine === 'hobbit' ? created.service.hobbitSlots : created.service.slots;
  const player = Object.values(created.service.store.players)[0];
  const f = {
    req, game, player, requests, spinUrl, endpoint,
    queue: [], fallback: 'loss', failAt: 0,
    get now() { return now; },
    advance(ms) { now += ms; },
    async close() {
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
      created.shutdown();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
  game.forced = () => {
    const kind = f.queue.length ? f.queue.shift() : f.fallback;
    if (kind === 'jackpot') { game.jackpot.force = 'mini'; return outcome(machine, 'loss'); }
    game.jackpot.force = 'off';
    return outcome(machine, kind);
  };
  f.controller = () => {
    const c = new AutoSpin({
      now: () => now,
      spin: async (run) => {
        if (run.cancelled()) return;
        const body = { bet: run.bet, auto: true };
        requests.push({ t: now, url: spinUrl, body });
        if (f.failAt && requests.length === f.failAt) throw new Error('Network failed');
        const r = await req('POST', spinUrl, body);
        await f.onResult?.(c, r);
        return r;
      },
    });
    c.wait = async (ms) => { now += ms; };
    return c;
  };
  f.start = async (c, settings = {}, bet = 1) => {
    const v = await req('GET', endpoint);
    const s = { ...defaultAutoSettings(v.bankroll, bet), bonus: false, bigWin: false, ...settings };
    return c.start(s, { balance: v.bankroll, maxBet: v.maxBet, bet });
  };
  markSlotRequest(-Infinity);
  return f;
}

async function using(machine, fn) {
  const f = await fixture(machine);
  try { await fn(f); } finally { await f.close(); }
}

for (const machine of ['hobbit', 'squatch']) {
  for (const count of [10, 25, 50, 100]) {
  test(machine + ': ' + count + ' auto-spins use the normal server endpoint and conserve money', async () => {
    await using(machine, async (f) => {
      for (const _once of [1]) {
        const before = f.player.bankroll;
        const life = (await f.req('GET', f.endpoint)).life?.spins;
        const offset = f.requests.length;
        f.queue = ['small', 'loss', 10];
        const results = [];
        f.onResult = (_c, r) => { results.push(r); };
        const c = f.controller();
        await f.start(c, { count });
        assert.equal(c.state.reason, count === 100 ? 'reality' : 'count');
        assert.equal(c.state.played, count);
        const sent = f.requests.slice(offset);
        assert.equal(sent.length, c.state.played);
        assert.ok(sent.length <= count);
        assert.equal(c.state.remaining, count - sent.length);
        let net = 0;
        for (let i = 0; i < sent.length; i++) {
          assert.equal(sent[i].url, f.spinUrl);
          assert.deepEqual(sent[i].body, { bet: 1, auto: true });
          if (i) assert.ok(sent[i].t - sent[i - 1].t >= AUTO_INTERVAL_MS);
          net = cents(net + results[i].win + (results[i].progressiveWin?.amount || 0) - results[i].bet);
        }
        assert.equal(c.state.net, net);
        assert.equal(f.player.bankroll, cents(before + net));
        if (life !== undefined) assert.equal((await f.req('GET', f.endpoint)).life.spins, life + sent.length);
        await f.req('POST', f.endpoint === '/slots' ? '/slots/end' : '/slots/hobbit-hole/end', {});
      }
    });
  });
  }

  test(machine + ': auto-spin stops on each enabled condition', async () => {
    await using(machine, async (f) => {
      const cases = [
        [{ bonus: true }, 'bonus', 'bonus'],
        [{ bonus: true }, 'jackpot', 'bonus'],
        [{ bigWin: true, bigWinX: 10 }, 10, 'bigWin'],
        [{ bigWin: true, bigWinX: 25 }, 25, 'bigWin'],
        [{ bigWin: true, bigWinX: 50 }, 50, 'bigWin'],
        [{ balance: true }, null, 'balance'],
        [{ loss: true, maxLoss: 3 }, null, 'loss'],
      ];
      for (const [settings, kind, reason] of cases) {
        if (reason === 'balance') settings.minBalance = f.player.bankroll - 2.5;
        f.queue = kind === null ? [] : ['small', kind];
        f.fallback = 'loss';
        const c = f.controller();
        const before = f.player.bankroll;
        await f.start(c, { count: 25, ...settings });
        assert.equal(c.state.reason, reason);
        assert.equal(c.state.played, kind === null ? 3 : 2);
        assert.equal(c.state.net, cents(f.player.bankroll - before));
        assert.equal(c.locked, false);
      }

      // Disabled conditions do not stop the run.
      f.queue = ['bonus', 25, 'loss', 'loss'];
      const off = f.controller();
      await f.start(off, { count: 10, bonus: false, bigWin: false, balance: false, minBalance: 99999, loss: false, maxLoss: 0.01 });
      assert.equal(off.state.reason, 'count');
      assert.equal(off.state.played, 10);
    });
  });

  test(machine + ': manual stop, unlimited mode, errors, and server refusals never send extra paid spins', async () => {
    await using(machine, async (f) => {
      const c = f.controller();
      f.onResult = async (controller) => {
        if (f.requests.length === 1) assert.equal(await f.start(controller, { count: 10 }), false);
        if (f.requests.length === 3) controller.stop();
      };
      await f.start(c, { count: Infinity });
      assert.equal(c.state.reason, 'stopped');
      assert.equal(f.requests.length, 3);
      assert.equal(f.player.bankroll, 997);

      f.onResult = null;
      f.failAt = 5;
      const failed = f.controller();
      await f.start(failed, { count: 10 });
      assert.equal(failed.state.reason, 'error');
      assert.equal(f.requests.length, 5);
      assert.equal(failed.state.played, 1);
      assert.equal(f.player.bankroll, 996);
      f.failAt = 0;

      // Stop during the pause between spins.
      const paused = f.controller();
      const original = paused.wait.bind(paused);
      paused.wait = async (ms) => { await original(ms); if (paused.state.played === 1) paused.stop(); };
      await f.start(paused, { count: 10 });
      assert.equal(paused.state.played, 1);
      assert.equal(paused.state.reason, 'stopped');

      const before = f.player.bankroll;
      f.advance(2000);
      await assert.rejects(f.req('POST', f.spinUrl, { bet: 7, auto: true }), { status: 400 });
      await assert.rejects(f.req('POST', f.spinUrl, { bet: 100, auto: true }), { status: 402 });
      await assert.rejects(f.req('POST', f.spinUrl, { bet: 1, auto: true }, false), { status: 401 });
      assert.equal(f.player.bankroll, before);

      await f.req('POST', f.spinUrl, { bet: 1, auto: true, win: 100000 });
      assert.equal(f.player.bankroll, before - 1, 'client cannot supply a payout');
      f.advance(SLOTS.minGapMs + 100);
      await assert.rejects(f.req('POST', f.spinUrl, { bet: 1, auto: true }), { status: 429 });
      assert.equal(f.player.bankroll, before - 1);
      f.advance(SLOTS.autoMinGapMs);
      await f.req('POST', f.spinUrl, { bet: 1, auto: true });

      f.advance(2000);
      const refused = f.controller();
      // Another tab spins just before the automatic request reaches the server.
      const spin = refused.spin;
      refused.spin = async (run) => {
        await f.req('POST', f.spinUrl, { bet: 1 });
        return spin(run);
      };
      await f.start(refused, { count: 10 });
      assert.equal(refused.state.reason, 'error');
      assert.equal(refused.state.played, 0);

      await f.req('POST', '/dev/cash', { to: 12 });
      f.advance(2000);
      const poor = f.controller();
      await f.start(poor, { count: Infinity });
      assert.equal(poor.state.reason, 'funds');
      assert.equal(f.player.bankroll, 0);
      assert.equal(poor.state.played, 12);
    });
  });
}

test('auto-spin stops for existing reality checks and breaks, and rejects invalid limits', async () => {
  for (const response of [{ reality: { spins: 100 } }, { breakUntil: 123 }]) {
    let t = Date.now() + 100000;
    let calls = 0;
    const c = new AutoSpin({ now: () => t, spin: async () => { calls++; return { bet: 1, win: 0, bankroll: 99, maxBet: 5, result: {}, ...response }; } });
    c.wait = async (ms) => { t += ms; };
    await c.start(defaultAutoSettings(100), { balance: 100, maxBet: 10, bet: 1 });
    assert.equal(calls, 1);
    assert.equal(c.state.reason, response.breakUntil ? 'break' : 'reality');
  }
  const c = new AutoSpin({ spin: async () => { throw new Error('must not spin'); } });
  await assert.rejects(c.start({ ...defaultAutoSettings(100), loss: true, maxLoss: '' }, { balance: 100, maxBet: 10, bet: 1 }));
  await assert.rejects(c.start({ ...defaultAutoSettings(100), count: 1000 }, { balance: 100, maxBet: 10, bet: 1 }));
});
