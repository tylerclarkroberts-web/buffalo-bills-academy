// Lobby cleanup checks: Leprechaun Gold popup/banner retired (Foreman's debt kept),
// one consolidated Promptness bar on Home, Sponsored ads on the right column,
// and unpaged natural-scroll lists in Home.jsx and WhoseTurn.jsx.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('goldBanner retires Leprechaun Gold live/over/pardon banners while keeping Foreman debt', () => {
  const leprechaun = read('client/src/leprechaun/Leprechaun.jsx');
  const match = leprechaun.match(/export function goldBanner\(([^)]*)\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(match, 'goldBanner function exists');
  const goldBanner = new Function(...match[1].split(',').map((s) => s.trim()), match[2]);

  const me = { id: 'p1', bankroll: 500 };
  assert.equal(goldBanner(me, { state: 'live', claimed: false }, '/'), null);
  assert.equal(goldBanner(me, { state: 'live', claimed: true }, '/'), null);
  assert.equal(goldBanner(me, { state: 'over', result: { kept: 15000 } }, '/'), null);
  assert.equal(goldBanner(me, { state: 'over', result: { kept: 15000, pardonedAt: 123 } }, '/'), null);

  const debtor = { id: 'p2', bankroll: -42 };
  assert.equal(goldBanner(debtor, { state: 'over', result: { kept: 0 } }, '/'), 'debt');
  assert.equal(goldBanner(debtor, null, '/profile'), 'debt');
  assert.equal(goldBanner(debtor, null, '/worksheet'), null);
});

test('Home uses one LobbyPromptness bar, moves SatireAds to the right column, and drops Paged', () => {
  const home = read('client/src/Home.jsx');
  const whoseTurn = read('client/src/turns/WhoseTurn.jsx');
  const leprechaun = read('client/src/leprechaun/Leprechaun.jsx');

  assert.match(home, /<LobbyPromptness\b/);
  assert.doesNotMatch(home, /<PromptnessBanners\b/);
  assert.doesNotMatch(home, /<Paged\b/);
  assert.doesNotMatch(whoseTurn, /<Paged\b/);

  // Right column holds both the games strip and SatireAds as siblings (keeping lb-games clean for gfr-party-lobby.test.js).
  const gamesCol = home.match(/<div className="lb-col lb-games-col">([\s\S]*?)<\/div>\s*\) : \(/);
  assert.ok(gamesCol, 'desktop right games column exists');
  assert.match(gamesCol[1], /<div className="lb-games">[\s\S]*?<\/div>\s*<SatireAds \/>/);

  // Signed-out wide layout also puts SatireAds on the right column, not under Your tables.
  const signedOutRight = home.match(/<div className="lb-col lobby-with-ad">([\s\S]*?)<\/div>/);
  assert.ok(signedOutRight, 'signed-out right column exists');
  assert.match(signedOutRight[1], /How to join/);
  assert.match(signedOutRight[1], /<SatireAds \/>/);
  assert.equal((home.match(/<SatireAds \/>/g) || []).length, 3, 'narrow + wide signed-in right + wide signed-out right');

  // LeprechaunHost no longer renders the gold banner or Guntrad popup card.
  assert.doesNotMatch(leprechaun, /gold-banner|GuntradCard|data-test="gold-card"/);
  assert.match(leprechaun, /data-test="debt-banner"/);
});
