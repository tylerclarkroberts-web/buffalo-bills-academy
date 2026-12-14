// THE GFR Party "direction A" palette: cue colours must be readable (WCAG contrast) and must not be confusable with
// the brand red (bad luck is cyan, money is gold, danger is hazard yellow/black).
import test from 'node:test';
import assert from 'node:assert/strict';
import { P5 } from '../client/src/party/p5/style.js';

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('type and cue pairs meet WCAG contrast', () => {
  const pairs = [
    ['white type on ink', P5.paper, P5.ink, 7],
    ['white type on red panels (large type)', P5.paper, P5.red, 4.5],
    ['ink type on white cards', P5.ink, P5.paper, 7],
    ['gold money cue on ink', P5.gold, P5.ink, 7],
    ['ink type on gold coin spaces', P5.ink, P5.gold, 7],
    ['cyan bad-luck rim on ink hexagon', P5.cyan, P5.ink, 7],
    ['white minus on ink hexagon', P5.paper, P5.ink, 7],
    ['hazard yellow on ink stripes', P5.gold, P5.ink, 7],
  ];
  for (const [what, fg, bg, min] of pairs) assert.ok(ratio(fg, bg) >= min, `${what}: ${ratio(fg, bg).toFixed(2)} < ${min}`);
});
