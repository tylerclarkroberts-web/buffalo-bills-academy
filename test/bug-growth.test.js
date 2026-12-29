import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { bugScale, spriteCanvas, spriteGrid, youngForm } from '../client/src/barn/sprite.js';

function context() {
  return {
    images: [], pixels: [], shadows: [],
    save() {}, restore() {}, beginPath() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
    translate() {}, rotate() {}, scale() {}, arc() {}, bezierCurveTo() {},
    ellipse(...args) { this.shadows.push(args); },
    fillRect(...args) { this.pixels.push([this.fillStyle, ...args]); },
    drawImage(...args) { this.images.push(args); },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
}
function mockCanvas(t) {
  class Canvas {
    constructor(width, height) { this.width = width; this.height = height; this.context = context(); }
    getContext() { return this.context; }
  }
  const oldOffscreen = globalThis.OffscreenCanvas, oldDocument = globalThis.document;
  globalThis.OffscreenCanvas = Canvas;
  globalThis.document = { createElement: () => new Canvas(0, 0) };
  t.after(() => {
    if (oldOffscreen === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = oldOffscreen;
    if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument;
  });
}

test('bug growth increases at every level, stops at ten, and missing legacy levels keep adult size', () => {
  assert.equal(bugScale(1), 0.775);
  assert.equal(bugScale(10), 1);
  for (let level = 2; level <= 10; level++) assert.ok(bugScale(level) > bugScale(level - 1));
  assert.equal(bugScale(-10), bugScale(1));
  assert.equal(bugScale(100), 1);
  assert.equal(bugScale(4.8), bugScale(4));
  for (const value of [undefined, null, NaN, Infinity, '4']) assert.equal(bugScale(value), 1);
});

test('all species use their appropriate young form and switch cached art at level three only when needed', t => {
  mockCanvas(t);
  const larvae = {
    grub: ['ceroplophana', 'lamprima', 'sagra', 'polyphylla', 'phanaeus', 'bertholdia'],
    'legless-grub': ['trachelophorus', 'eupholus', 'pachyrhynchus', 'solenopsis', 'odontomachus', 'colobopsis', 'dasymutilla', 'ampulex', 'megachile', 'titanomyrma', 'ceratomyrmex', 'mesophyletis', 'cascoplecia', 'sirenobethylus'],
    borer: ['chrysochroa', 'macrodontia', 'melanophila', 'phloeodes'], crawler: ['onymacris', 'brachinus', 'manticora', 'pheropsophus', 'dytiscus', 'gyrinus', 'photuris', 'darwinylus', 'jeholopsyche'],
    'jawed-larva': ['mantispa', 'nemoptera', 'kalligramma'], caddis: ['helicopsyche'],
  };
  const expected = Object.fromEntries(Object.entries(larvae).flatMap(([form, ids]) => ids.map(id => [id, form])));
  const nymphs = ['bocydium', 'phrictus', 'pyrops', 'graphocephala', 'umbonia', 'platymeris', 'acanthaspis', 'heteropteryx', 'pseudocreobotra', 'deroplatys', 'empusa', 'lethocerus', 'sphaerocoris',
    'pyrrhocoris', 'brevisana', 'micronecta', 'gromphadorhina', 'gryllotalpa', 'notonecta', 'halobates', 'peruphasma', 'dryococelus', 'meganeura', 'menacanthus',
    'arthropleura', 'isotelus', 'pseudopulex', 'jaekelopterus', 'pulmonoscorpius', 'hallucigenia', 'chimerarachne', 'anomalocaris',
    'opabinia', 'callichimaera', 'secondhand', 'uniontick',
    'euphoberia', 'mazothairos', 'eophyllium', 'archaboilus', 'aethiocarenus', 'marrella', 'wiwaxia', 'aegirocassis', 'tokummia', 'mongolarachne', 'gigatitan', 'mazoscolopendra', 'rhyniella',
    'archaea', 'megamonodontium', 'douglassarachne', 'deinocroton', 'meganeuropsis', 'pambdelurion',
    'pterygotus', 'brontoscorpio', 'hibbertopterus', 'hurdia', 'sanctacaris', 'clatrotitan', 'coxoplectoptera',
    'dynastes', 'goliathscorpio', 'acidpulex',
    'chrysomallon', 'polymita', 'conus', 'janthina', 'cypraea', 'papustyla'];
  const larvaeForLife = ['phrixothrix', 'arachnocampa', 'myrmeleon', 'hallucinochrysa']; // drawn as the larva at every level
  const cameos = ['steeze']; // not an insect: no larval form, same picture at every level
  assert.equal(Object.keys(expected).length, 37);
  assert.equal(ROSTER.length, Object.keys(expected).length + nymphs.length + larvaeForLife.length + cameos.length);
  for (const bug of ROSTER) {
    if (!expected[bug.id]) assert.ok(nymphs.includes(bug.id) || larvaeForLife.includes(bug.id) || cameos.includes(bug.id));
    assert.equal(youngForm(bug, 1), expected[bug.id], bug.id);
    assert.equal(youngForm(bug, 2), expected[bug.id], bug.id);
    for (const level of [3, 10, undefined]) assert.equal(youngForm(bug, level), undefined, bug.id);
    const young = spriteGrid(bug, 1), adult = spriteGrid(bug, 3);
    if (expected[bug.id]) assert.notDeepEqual(young, adult, `${bug.id} has a distinct larva`);
    else assert.deepEqual(young, adult, `${bug.id} keeps its nymph or larviform body`);
    for (const [level, grid] of [[1, young], [3, adult]]) {
      assert.equal(grid.length, 64); assert.ok(grid.every(row => row.length === 64));
      assert.ok(grid.flat().filter(Boolean).length > 100, `${bug.id}/${level} is visible`);
      assert.ok(grid.flat().every(color => color === null || /^#[0-9a-f]{6}$/i.test(color)), `${bug.id}/${level} has valid colors`);
      if (expected[bug.id] && level === 1 || bug.id === 'helicopsyche' && level === 3) {
        assert.ok([...grid[0], ...grid[63], ...grid.map(row => row[0]), ...grid.map(row => row[63])].every(color => color === null), `${bug.id}/${level} leaves room around its outline`);
      }
    }
    const first = spriteCanvas(bug, undefined, 1), grown = spriteCanvas(bug, undefined, 3);
    assert.equal(spriteCanvas(bug, undefined, 2), first);
    assert.equal(spriteCanvas(bug, undefined, 10), grown);
    assert.equal(spriteCanvas(bug), grown, 'unspecified levels use the adult form');
    if (expected[bug.id]) assert.notEqual(first, grown); else assert.equal(first, grown);
  }
});
