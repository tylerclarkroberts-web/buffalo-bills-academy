// "How THE GFR Party works" (/party/how): the spaces and items lists sit on white cards, but the Persona-style p5 skin
// sets white type on .hd, so the list text was white on white and unreadable. The lists must set a dark colour.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('How it works: the spaces and items lists are dark type on their white cards', () => {
  const css = read('client/src/party/p5/paint.css');
  const rule = css.match(/\.hd-how-spaces li, \.hd-how-items li \{([^}]*)\}/);
  assert.ok(rule, 'list rule exists');
  const color = rule[1].match(/(?:^|;)\s*color:\s*(#[0-9a-f]{6})/i);
  assert.ok(color, 'the lists set their own text colour instead of inheriting the white .hd type');
  const section = css.match(/\.hd-how section \{([^}]*)\}/);
  const bg = section?.[1].match(/background:\s*(#[0-9a-f]{3,6})/i)?.[1] || '#fff';
  const card = bg.length === 4 ? `#${[...bg.slice(1)].map((c) => c + c).join('')}` : bg;
  assert.ok(ratio(color[1], card) >= 7, `list text ${color[1]} on card ${card}: ${ratio(color[1], card).toFixed(2)} < 7`);
});
