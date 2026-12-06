// EL HALO: the English behind the Spanish. The tooltip itself needs a browser, but the dictionary and the
// data tables it reads can be checked here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { t } from '../client/src/mines/elhalo/translate.js';
import * as L from '../server/elhalo/rules.js';
import { BADGES } from '../server/elhalo/badges.js';
import { CHILE_POWERS } from '../server/elhalo/chiles.js';
import { BUILDINGS, FORTS } from '../server/elhalo/map.js';

test('every name the game puts on screen has an English behind it', () => {
  for (const [id, w] of Object.entries(L.WEAPONS)) assert.ok(w.en, `${id} needs an English`);
  for (const [id, d] of Object.entries(L.DIFFICULTIES)) assert.ok(d.en, `${id} needs an English`);
  for (const b of BADGES) assert.ok(b.en, `${b.id} needs an English`);
  for (const c of CHILE_POWERS) assert.ok(c.en, `${c.id} needs an English`);
  for (const b of BUILDINGS) {
    assert.ok(b.en, `${b.id} needs an English`);
    if (b.buy) assert.ok(b.buy.en, `${b.id} buy needs an English`);
  }
  for (const f of FORTS) assert.ok(f.en, `${f.id} needs an English`);
  for (const k of L.LOOK_KEYS) {
    assert.equal(L.LOOK_EN[k]?.length, L.LOOK[k].length, `${k}: the English list must line up with the Spanish one`);
    for (const en of L.LOOK_EN[k] || []) assert.ok(en, `${k} needs an English for every option`);
  }
});

test('the translator knows the Spanish the game puts on screen', () => {
  assert.equal(t('OLEADA'), 'WAVE');
  assert.equal(t('EN CAMINO'), 'ON THE WAY');
  assert.equal(t('SE VA LA TROCA'), 'THE TRUCK IS LEAVING');
  assert.equal(t('¡POR LA ESPALDA!'), 'FROM BEHIND!');
  assert.equal(t('ELOTE Y BALAS'), 'CORN AND BULLETS');
  assert.equal(t('¡ELOTE Y BALAS!'), 'CORN AND BULLETS!');
  assert.equal(t('EL TORO TE ESPERA EN EL CENTRO'), 'EL TORO WAITS FOR YOU IN THE MIDDLE');
});

test('a number in the middle does not stop it', () => {
  assert.equal(t('9 EN CAMINO'), '9 ON THE WAY');
  assert.equal(t('¡OLEADA 3 LIMPIA!'), '¡WAVE 3 CLEAR!');
  assert.equal(t('SIGUIENTE EN 12'), 'NEXT IN 12');
});

test('nothing to say means no tooltip, not a wrong one', () => {
  assert.equal(t('EL HALO'), null, 'the name of the game stays as it is');
  assert.equal(t(''), null);
  assert.equal(t(undefined), null);
  assert.equal(t(null), null);
  assert.equal(t(42), null);
});
