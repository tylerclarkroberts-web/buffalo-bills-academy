// GFR Party belongs in the Games section on every lobby layout: the desktop Games strip (wide, fine pointer),
// the narrow Games tab, and the touch lobby's Games view. Each spot keeps the party gate (me.party).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const home = fs.readFileSync(new URL('../client/src/Home.jsx', import.meta.url), 'utf8');

test('desktop Games strip lists GFR Party first, gated by me.party', () => {
  const strip = home.match(/<div className="lb-games">(.*?)<\/div>/s);
  assert.ok(strip, 'desktop Games strip exists');
  assert.match(strip[1], /^\{me\.party && <HoedownCard \/>\}<BlackjackCard \/>/);
  for (const c of ['SlotsCard', 'FoffCard', 'ScumCard', 'ElHaloCard', 'BichosCard', 'ColoniaCard', 'ThrowdownCard']) assert.ok(strip[1].includes('<' + c + ' />'), c + ' still listed');
});

test('the desktop GFR Party card uses the same card markup as the other games', () => {
  const card = home.match(/function HoedownCard\(\) \{(.*?)\n\}/s);
  assert.ok(card, 'HoedownCard exists');
  assert.match(card[1], /className="panel lb-card lb-slots lb-hd" data-test="hoedown-card"/);
  assert.match(card[1], /<HoedownPromo bare \/>/);
  assert.match(home, /const HoedownPromo = lazy\(/, 'still lazily loaded');
});

test('narrow Games tab and touch lobby Games view still list GFR Party behind the gate', () => {
  const hits = home.match(/partyOk && <Suspense fallback=\{null\}><HoedownPromo \/><\/Suspense>/g) || [];
  assert.equal(hits.length, 2);
  assert.match(home, /renderGamesPromos=\{\(\) => \(\s*<div className="promo-pair" data-test="lobby-games">/);
});
