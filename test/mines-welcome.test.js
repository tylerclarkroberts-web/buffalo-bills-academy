// The Early Shift walk down to the time clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { foremanAccount, foremanWarning, foremanTracks, lastWarning, homecoming, testimony, voices, shiftMemory } from '../client/src/mines/returnLine.js';
import { CHAMBER, PLATFORM, WALK, marker, story, track } from '../client/src/mines/earlyShift.js';
import { punchClock } from '../client/src/mines/shaftPayroll.js';
import { shaftSound } from '../client/src/mines/shaftSound.js';
import { MineAudio } from '../client/src/mines/audio.js';

test('the sealed clock tracks sightings per miner, even without browser storage', () => {
  const now = Date.parse('2032-05-01T18:00:00Z'), later = now + 6 * 60 * 60 * 1000;
  const noRoll = () => assert.fail('first sightings and cooldowns are deterministic');
  assert.ok(punchClock('lin', now, noRoll));
  assert.ok(!punchClock('lin', later - 1, noRoll));
  assert.ok(punchClock('dan', later - 1, noRoll));
  assert.ok(!punchClock('lin', later, () => 1 / 3));
  assert.ok(punchClock('lin', later + 1, () => 0.32), 'a missed roll does not restart the cooldown');
  assert.ok(!punchClock('lin', later + 2, noRoll));
});

test('a muted payroll clock never starts the mine sound system', () => {
  const audio = new MineAudio();
  assert.equal(audio.payrollClunk(), undefined);
  assert.equal(audio.ctx, null);
  audio.ctx = { state: 'running' };
  audio.master = {};
  assert.equal(audio.payrollClunk(), undefined);
});

test('the Early Shift track descends to the flat bridge, with a 45–60 second approach to the clock', () => {
  assert.ok((PLATFORM - 2) / WALK >= 45 && PLATFORM / WALK <= 60);
  assert.equal(marker(0), 0);
  assert.equal(marker(PLATFORM), story.length - 1);
  assert.doesNotMatch(story.flat().join(' '), /time machine|time travel|million years/i);
  for (let d = 1; d <= PLATFORM; d++) {
    const a = track(d - 1), b = track(d);
    assert.equal(b.z, -d);
    assert.ok(Math.abs(a.x - b.x) < .5 && Math.abs(a.yaw - b.yaw) < .09);
    assert.ok(d <= CHAMBER ? b.y < a.y : b.y === 0 && b.x === 0);
  }
});

test('the railway reveals the nursery on arrival and leaves the inspector’s fate for the Valley', () => {
  const text = rows => rows.map(([, heading, note]) => heading + ' ' + note).join(' ');
  const beforeNursery = text(story.filter(([at]) => at < 94));
  assert.match(beforeNursery, /blue sky.*crack/i);
  assert.match(beforeNursery, /work order.*Heeshee Mazode/i);
  assert.match(beforeNursery, /missing.*county inspector/i);
  assert.doesNotMatch(beforeNursery, /nursery|dozer tracks|egg|shell/i);
  assert.match(text([story[marker(97)]]), /nursery.*crushed eggshells.*dozer tracks/i);
  assert.match(text([story[marker(PLATFORM)]]), /first acid intake.*clock.*holds the passage open/i);
  assert.doesNotMatch(text(story), /died|dead|body|remains|heat line|rewind|another (?:me|him)|million years/i);
});

test('the Foreman never gives the crew’s testimony or the price at the lift', () => {
  const door = [...foremanWarning, ...foremanAccount, ...Object.values(shiftMemory), ...lastWarning(false), ...lastWarning(true)];
  for (const { text, reply } of door)
    assert.doesNotMatch([text, reply].join(' '), /sacrific|stomp|fire|eggs?|nursery|inspector|dozer|follower|machine|heeshee/i);
  assert.equal(foremanAccount.length, 3);
  assert.match(foremanAccount.at(-1).text, /strong bug.*trust.*level ten.*five full buckets/i);
});

test('the Foreman remembers the guide at the tracks and distinguishes the two ways of losing him', () => {
  const reply = (opened, betrayed) => homecoming('Pip', opened, betrayed).map(l => l.text).join(' ');
  assert.match(reply(true, false), /Where’s Pip.*saucer.*pit.*came back for you.*same for him.*door open/);
  assert.match(reply(true, true), /Where’s Pip.*both got out.*saucer.*went back/);
  assert.match(reply(false), /Pip.*saucer.*proud/);
  assert.match(foremanTracks[0].text, /tracks.*put his saucer away/);
});

test('each pyramid line has a speaker cue and only the Follower needs recordings', () => {
  const clips = new Map();
  for (const count of [1, 2]) for (const spared of [true, false]) {
    const lines = testimony(count, spared);
    assert.equal(lines.filter(l => l.speaker === 'follower').length, 1);
    if (!spared) {
      assert.deepEqual(new Set(lines.map(l => l.speaker).filter(Boolean)), new Set(Object.keys(voices)));
      assert.match(lines.map(l => l.text).join(' '), /signal inside this pyramid.*dug thirteen.*past that gate.*machine.*eggs.*dozer.*follower.*foreman was the switchman/i);
    }
    const question = lines.findIndex(l => l.cue === 'remember');
    assert.ok(question >= 0);
    assert.equal(lines[question + 1].cue, 'reveal');
    const who = count === 1 ? 'your guide' : 'your guide and the others';
    assert.equal(lines[question + 1].text, 'Give ' + who + ' to the fire. That is the price to be paid. And the door will open.');
    assert.match(lines.at(-1).text, /You can say no.*I saw him do it/);
    assert.equal(lines[question].voice, undefined);
    for (const { speaker, voice, text } of lines.filter(l => l.speaker)) {
      assert.doesNotMatch(text, /forgive|stomp|hang on|pull .* up/i);
      assert.ok(voice.startsWith(speaker), voice);
      assert.equal(clips.get(voice) ?? text, text);
      clips.set(voice, text);
    }
  }
  const foreman = [...Object.values(shiftMemory), ...foremanAccount, ...foremanWarning, ...foremanTracks, ...lastWarning(true), ...lastWarning(false),
    ...homecoming('@', false), ...homecoming('@', true), ...homecoming('@', true, true)];
  for (const { voice, text } of foreman) {
    if (text.includes('@')) assert.equal(voice, undefined);
    else {
      assert.ok(voice && !clips.has(voice));
    }
  }
  for (const name of clips.keys()) {
    if (name.startsWith('follower')) assert.ok(existsSync(new URL('../client/public/shaft13/' + name + '.mp3', import.meta.url)), name);
  }
});

test('crew, Foreman and nurse produce distinct short mumbles without loading speech', t => {
  const requests = [], sounds = [];
  t.mock.method(globalThis, 'fetch', async url => { requests.push(url); return { ok: false }; });
  const ctx = {
    currentTime: 0, sampleRate: 24000,
    createBuffer(_, size) {
      const samples = new Float32Array(size);
      return { getChannelData: () => samples, sampleRate: this.sampleRate };
    },
    createGain: () => ({ connect() {}, gain: { setTargetAtTime() {} } }),
    createBufferSource: () => ({ connect() {}, stop() {}, start() { sounds.push(this.buffer.getChannelData(0)); } }),
  };
  const track = shaftSound(ctx);
  for (const cue of ['office10', 'nurseUrgent', 'heesheePick', 'osamaNo', 'jafarSignal']) {
    track.speech(cue);
    assert.ok(track.speechLevel > 0);
  }
  assert.equal(sounds.length, 5);
  assert.equal(new Set(sounds.map(s => s[200])).size, 5);
  for (const s of sounds) assert.ok(s.length < 1.5 * ctx.sampleRate && s.every(v => Math.abs(v) < 1));
  track.speech('followerGuide');
  track.speech('followerMany');
  assert.deepEqual(requests, ['/shaft13/followerGuide.mp3', '/shaft13/followerMany.mp3']);
  track.dispose();
});
