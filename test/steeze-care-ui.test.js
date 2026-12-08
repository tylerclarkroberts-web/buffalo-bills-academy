// STEEZE's barn care row keeps Feed, Play and Discuss politics; ordinary species show Feed and Play plus Unruly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const barn = fs.readFileSync(path.join(root, 'client/src/barn/Barn.jsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'client/src/barn/barn.css'), 'utf8');

test('the barn care row labels STEEZE through careLabel, and keeps Feed/Play + Unruly for everyone else', () => {
  assert.match(barn, /import \{ isSteeze, careLabel, steezeCareLine \} from '..\/..\/..\/server\/engine\/steeze.js'/);
  assert.match(barn, /const ACT = \{ feed: \['Feed', 'free'\], play: \['Play', 'free'\] \}/);
  assert.match(barn, /isSteeze\(pen\.species\) \? \['feed', 'play', 'clean'\] : Object\.keys\(ACT\)/);
  assert.match(barn, /data-test="need-unruly"/);
  assert.match(barn, /careLabel\(k, pen.species\)/);
  assert.match(barn, /steeze-acts/);
  assert.match(barn, /steezeCareLine\(action, cared.species\)/);
  assert.match(css, /\.barn-acts\.steeze-acts \.btn/);
  assert.match(css, /white-space: normal/);
});

test('the Bugdex and XP line do not hint that STEEZE can evolve', () => {
  assert.match(barn, /isSteeze\(bug.id\) \? \[0\]/);
  assert.match(barn, /stages\.length > 1 && <span className="dex-pips"/, 'no stage marks on its tile');
  assert.match(barn, /stagesOf\(on\.bug\)\.length > 1 && <div className="dex-stages"/, 'and no stage buttons on its card');
  assert.match(barn, /pen\.cap >= LEVEL_CAP \? ' · top level' : ' · XP carries forward'/);
  assert.doesNotMatch(barn, /evolution progress|can evolve|will evolve/i);
});
