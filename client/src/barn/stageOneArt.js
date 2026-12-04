// Stage I, redrawn in retro GBC/GBA pocket-monster style: front & 3/4 creature poses with bold silhouettes,
// expressive eyes, chunky limbs, and punchy 5-tone palettes (`[outline, dark, base, light, accent]`).
// Used only for Stage I (`stage === 0`); Stage II, botched Stage II, and Stage III keep their existing renderers.

export const STAGE_ONE_PAL = {
  ceroplophana:   ['#1a0d04', '#6e3814', '#b86826', '#f0a848', '#ffe478'],
  bocydium:       ['#181006', '#5e4418', '#a88238', '#e8c468', '#52e0ff'],
  phrictus:       ['#1e0608', '#781e1a', '#c84a2a', '#f49a4a', '#ff4a5a'],
  pyrops:         ['#06180c', '#1c5a2c', '#3c9844', '#a4dc68', '#ff9020'],
  graphocephala:  ['#080c24', '#183898', '#386ae0', '#88c0ff', '#ff3a30'],
  umbonia:        ['#0c1806', '#3a6e16', '#72b82a', '#c8f06a', '#e83a3a'],
  trachelophorus: ['#180606', '#282228', '#c82024', '#ff6a4a', '#f4d060'],
  eupholus:       ['#061820', '#0c5a78', '#1aa8c4', '#7af4e8', '#1c202c'],
  pachyrhynchus:  ['#0a0818', '#241c4e', '#3e3488', '#7c6cd0', '#ff9a2a'],
  platymeris:     ['#0c0c12', '#242430', '#404050', '#707088', '#ff442a'],
  acanthaspis:    ['#180a06', '#5a2e16', '#98562c', '#d4965a', '#f04224'],
  helicopsyche:   ['#181208', '#685432', '#aa8e58', '#e4d098', '#58c8a0'],
  chrysochroa:    ['#04180c', '#0e6a34', '#22b85e', '#88f49a', '#ee4ae0'],
  lamprima:       ['#141204', '#6a6814', '#b8b824', '#f4ec64', '#46e090'],
  onymacris:      ['#0c0e18', '#222638', '#3a4058', '#687090', '#6ae0ff'],
  brachinus:      ['#1a0a04', '#983a10', '#e06a20', '#ffba5a', '#2aa498'],
  phrixothrix:    ['#100a08', '#442c1a', '#78502c', '#b4f058', '#ff3420'],
  macrodontia:    ['#180a04', '#582c12', '#985426', '#dc9a5a', '#f8e6be'],
  sagra:          ['#06180a', '#166830', '#2eb858', '#d8d44a', '#e84a70'],
  manticora:      ['#0c0c14', '#20222e', '#363a4c', '#666e88', '#f0ece0'],
  heteropteryx:   ['#081606', '#2a7218', '#5cc42c', '#b8f478', '#ff529c'],
  mantispa:       ['#161004', '#7a6016', '#c8a232', '#f8dc78', '#7ad8ff'],
  nemoptera:      ['#161004', '#8a7210', '#dcc028', '#fff498', '#3c2a14'],
  pseudocreobotra:['#06160e', '#2e7e52', '#70d28c', '#ecfad8', '#ff5a2a'],
  deroplatys:     ['#180c04', '#5c3014', '#985a2c', '#d09662', '#261a14'],
  empusa:         ['#160a16', '#723a74', '#b86ab8', '#f8b8f4', '#58d47a'],
  polyphylla:     ['#140804', '#502214', '#8a4224', '#cc7a4c', '#f8f2e8'],
  phanaeus:       ['#160606', '#7c1a16', '#ce3822', '#4ae082', '#f0b840'],
  lethocerus:     ['#0e1006', '#3c4418', '#68762c', '#a8b860', '#ffd23a'],
  sphaerocoris:   ['#081406', '#2a6c1e', '#58b43c', '#e4d848', '#2e74e0'],
  pheropsophus:   ['#140c06', '#2a221c', '#483c32', '#82705e', '#ffa818'],
  melanophila:    ['#0c0c14', '#222432', '#3a3e54', '#68708e', '#ff6a22'],
  solenopsis:     ['#1a0604', '#7c1e0c', '#c83e1a', '#f4864a', '#ffe052'],
  pyrrhocoris:    ['#160404', '#7c1014', '#d42228', '#ff7062', '#221c22'],
  brevisana:      ['#061610', '#1e5c42', '#3a9c74', '#92e4b8', '#ff822a'],
  micronecta:     ['#161006', '#6a521e', '#b48c3e', '#eed07c', '#3c84d0'],
  bertholdia:     ['#1a0c06', '#884420', '#d07c44', '#f8ca90', '#fff8ee'],
  gromphadorhina: ['#140604', '#4e1a0c', '#88341c', '#cc7044', '#f4aa5a'],
  gryllotalpa:    ['#140c06', '#54381e', '#8e623a', '#d0a276', '#ff8240'],
  dytiscus:       ['#06120c', '#14442a', '#247446', '#66b87c', '#ffd23a'],
  notonecta:      ['#081212', '#446868', '#82b2aa', '#dcf6ec', '#ff343c'],
  gyrinus:        ['#080c18', '#1c2c5a', '#3452a0', '#7ca4e8', '#c0f4ff'],
  halobates:      ['#040c1a', '#104088', '#2278dc', '#86c8ff', '#f2fcff'],
  phloeodes:      ['#0c0c12', '#3a3c48', '#686c7c', '#a8aebc', '#ff983a'],
  photuris:       ['#100a06', '#422e1c', '#745434', '#b48e60', '#e8ff3a'],
  arachnocampa:   ['#041012', '#124a52', '#228a92', '#7ae6e6', '#c6fff6'],
  myrmeleon:      ['#140e06', '#684e2a', '#a8844e', '#e4c88c', '#ff6430'],
  odontomachus:   ['#180804', '#723012', '#b85420', '#f49a52', '#ffeeb8'],
  dasymutilla:    ['#180406', '#880c20', '#dc223c', '#ff7a8a', '#24181a'],
  peruphasma:     ['#0c0c14', '#242432', '#3c3e52', '#6a6e88', '#ff223a'],
  ampulex:        ['#041614', '#0c5c56', '#18a89a', '#7cf0de', '#ff3a2a'],
  colobopsis:     ['#180e04', '#704412', '#bc7622', '#f4ba5a', '#ffee38'],
  dryococelus:    ['#120804', '#402212', '#703e22', '#b47446', '#ffd25a'],
  megachile:      ['#0e0c0a', '#282420', '#484038', '#f2e8d0', '#ffb81a'],
  meganeura:      ['#04160c', '#125e32', '#24a052', '#94f4b8', '#ffcc3a'],
  menacanthus:    ['#181006', '#6e4a18', '#b88c32', '#f4d47c', '#e03020'],
};

const M = 31.5;
const eyes = (c, xL = 27.5, y = 18, r = 2.0, slant = 0) => {
  const x = Math.max(26.5, Math.min(29.5, xL));
  c.ell(x, y, r, r * 1.05, 'E');
  c.sym(Math.floor(x - 0.5), Math.floor(y - 0.5), 'G');
  if (slant) c.line(x - r, y - r - 0.4, x + r * 0.7, y - r + slant, 'D', 1);
};
const clawFoot = (c, hipX, hipY, kneeX, kneeY, footX, footY, w = 3) => {
  c.line(hipX, hipY, kneeX, kneeY, 'D', w);
  c.line(kneeX, kneeY, footX, footY, 'D', Math.max(1, w - 1));
  c.poly([[footX - 2, footY], [footX + 2.2, footY], [footX + 2.5, footY + 2], [footX - 2.5, footY + 2]], 'D');
};
const feeler = (c, x, y, mx, my, ex, ey, m = 'D') => {
  c.line(x, y, mx, my, m, 1);
  c.line(mx, my, ex, ey, m, 1);
};
const wingsBack = (c, x0, y0, pts, m = 'W') => c.poly([[x0, y0], ...pts], m);

// ---- 6 retro hatchling larvae (Lv 1–2 on holometabolous species) ----
const LARVAE = {
  grub(c) {
    // Curled chubby scarab grub sitting upright with tiny stubby legs and fierce little jaws
    c.ell(M, 42, 13, 12, 'L', false);
    c.ell(M, 34, 11, 9, 'W', false);
    for (let y = 36; y <= 50; y += 5) c.line(23, y, 40, y, 'D', 1, false);
    clawFoot(c, 22, 34, 16, 37, 17, 44, 2);
    c.ell(M, 21, 8, 7, 'B', false);
    eyes(c, 27.5, 21, 1.9);
    c.line(28, 26, 25, 30, 'A', 2);
  },
  'legless-grub'(c) {
    // Upright bouncy maggot/wasp grub with segmented rings and cheeky grin
    c.ell(M, 44, 12, 11, 'W', false);
    c.ell(M, 33, 10, 8, 'L', false);
    c.ell(M, 23, 8, 7, 'B', false);
    for (let y = 30; y <= 50; y += 5) c.line(24, y, 39, y, 'D', 1, false);
    eyes(c, 28, 22, 1.8);
    c.line(29, 25, 34, 25, 'A', 1, false);
  },
  borer(c) {
    // Coiled timber-borer wyrm with wide armored head shield
    c.ell(35, 48, 11, 8, 'L', false);
    c.ell(28, 38, 10, 8, 'W', false);
    c.ell(M, 26, 11, 8, 'B', false);
    c.ell(M, 17, 9, 6, 'B', false);
    eyes(c, 27, 17, 1.9, 0.5);
    c.line(27, 21, 24, 25, 'A', 2);
  },
  crawler(c) {
    // Scrappy six-legged predatory beetle larva in a low pounce
    clawFoot(c, 24, 30, 14, 26, 12, 34, 2);
    clawFoot(c, 24, 42, 14, 46, 14, 54, 2);
    c.ell(M, 42, 10, 12, 'B', false);
    c.ell(M, 30, 8, 7, 'L', false);
    c.ell(M, 20, 7, 6, 'B', false);
    eyes(c, 27.5, 20, 1.9, 0.6);
    c.line(28, 15, 24, 10, 'A', 2);
  },
  'jawed-larva'(c) {
    // Fierce lacewing/mantidfly larva with giant curved sickle jaws
    clawFoot(c, 24, 34, 15, 30, 14, 38, 2);
    clawFoot(c, 25, 45, 16, 49, 16, 56, 2);
    c.ell(M, 43, 11, 11, 'B', false);
    c.ell(M, 30, 8, 7, 'L', false);
    c.ell(M, 20, 7, 6, 'B', false);
    eyes(c, 27.5, 20, 1.9, 0.7);
    c.line(28, 15, 21, 9, 'A', 2); c.line(21, 9, 26, 6, 'A', 1);
  },
  caddis(c) {
    // Upright pebble-armored tube hermit peeking out the top
    c.poly([[21, 28], [42, 28], [45, 55], [18, 55]], 'L', false);
    for (const [x, y, rx, m] of [[24, 34, 3, 'D'], [36, 36, 3.2, 'B'], [29, 44, 3.5, 'D'], [38, 48, 3, 'L'], [23, 50, 3.2, 'B']]) c.ell(x, y, rx, 2.6, m, false);
    c.ell(M, 22, 8, 6, 'B', false);
    eyes(c, 27.5, 21, 1.9);
    feeler(c, 28, 17, 20, 11, 13, 13);
  },
};

// ---- 56 bespoke adult Stage I pocket-monster designs ----
const D = {};

D.ceroplophana = (c) => { // Horned Chafer: stout front-facing golden-brown rhino knight
  clawFoot(c, 23, 30, 12, 22, 10, 30, 3);
  clawFoot(c, 23, 45, 14, 51, 15, 57, 3);
  c.ell(M, 40, 14, 14, 'B', false);
  c.ell(M, 27, 11, 7, 'B', false);
  c.ell(M, 19, 8, 6, 'B', false);
  c.poly([[29, 17], [34, 17], [32, 5]], 'A', false);
  c.ell(31.5, 6, 3, 2, 'A', false);
  eyes(c, 27.5, 19, 1.9, 0.7);
  c.line(25, 34, 25, 48, 'L', 2);
};

D.bocydium = (c) => { // Brazilian Treehopper: tiny perched hopper topped by floating satellite spheres
  clawFoot(c, 24, 34, 15, 28, 13, 35, 2);
  clawFoot(c, 24, 46, 15, 50, 16, 57, 2);
  c.ell(M, 42, 11, 12, 'B', false);
  c.ell(M, 29, 9, 6, 'B', false);
  eyes(c, 27.5, 28, 2.0);
  c.line(M, 24, M, 10, 'D', 1, false);
  c.line(M, 13, 17, 8, 'D', 1);
  c.ell(16, 8, 3.6, 3.6, 'A');
  c.ell(23, 14, 2.8, 2.8, 'L');
  c.ell(M, 8, 3.6, 3.6, 'A', false);
};

D.phrictus = (c) => { // Dragon-headed Bug: wide crimson wings + five-pronged dragon snout
  wingsBack(c, 26, 30, [[8, 20], [5, 40], [18, 52], [27, 46]], 'A');
  clawFoot(c, 24, 34, 15, 26, 13, 33, 2);
  clawFoot(c, 24, 45, 16, 50, 17, 57, 2);
  c.ell(M, 41, 10, 13, 'B', false);
  c.ell(M, 26, 8, 6, 'B', false);
  c.poly([[27, 22], [36, 22], [34, 9], [29, 9]], 'L', false);
  c.line(31.5, 9, 25, 4, 'A', 1); c.line(31.5, 9, 31.5, 4, 'A', 1, false);
  eyes(c, 27.5, 25, 2.0, 0.6);
};

D.pyrops = (c) => { // Candle Lanternfly: long candy-red spotted snout + broad golden-green wings
  wingsBack(c, 26, 32, [[7, 24], [6, 46], [20, 54], [28, 46]], 'B');
  c.ell(15, 42, 4.5, 4, 'A');
  clawFoot(c, 24, 36, 16, 29, 14, 36, 2);
  clawFoot(c, 24, 46, 17, 51, 18, 57, 2);
  c.ell(M, 42, 9, 12, 'B', false);
  c.ell(M, 27, 7, 6, 'B', false);
  c.line(M, 22, M, 5, 'A', 3, false);
  for (let y = 7; y <= 19; y += 4) c.put(31, y, 'L');
  eyes(c, 27.5, 25, 2.0);
};

D.graphocephala = (c) => { // Candy-striped Leafhopper: sleek dart-bodied sprinter in electric blue/red stripes
  clawFoot(c, 25, 32, 16, 24, 13, 30, 2);
  c.line(25, 44, 11, 38, 'A', 3); c.line(11, 38, 12, 56, 'D', 2);
  c.poly([[M, 19], [20, 34], [23, 55], [M, 58]], 'B');
  for (let y = 34; y <= 50; y += 5) c.line(23, y, 40, y, 'A', 2, false);
  c.ell(M, 23, 9, 6, 'L', false);
  eyes(c, 26.5, 23, 2.1, -0.4);
};

D.umbonia = (c) => { // Thorn Bug: towering living rose-thorn shield with defiant brow
  clawFoot(c, 24, 36, 15, 31, 14, 38, 2);
  clawFoot(c, 24, 48, 16, 52, 17, 57, 2);
  c.ell(M, 44, 12, 11, 'B', false);
  c.poly([[20, 44], [43, 44], [35, 6], [29, 6]], 'B', false);
  c.line(31.5, 9, 31.5, 36, 'A', 2, false);
  eyes(c, 27, 29, 1.9, 0.7);
};

D.trachelophorus = (c) => { // Giraffe Weevil: towering crane neck + bright red wing-case cloak
  clawFoot(c, 23, 36, 14, 28, 11, 35, 2);
  clawFoot(c, 24, 47, 16, 51, 17, 57, 2);
  c.ell(M, 44, 12, 11, 'B', false);
  c.line(M, 44, M, 55, 'D', 1, false);
  c.ell(M, 34, 7, 5, 'D', false);
  c.line(M, 32, M, 14, 'D', 4, false);
  c.ell(M, 12, 5.5, 4.5, 'D', false);
  eyes(c, 28, 12, 1.8, 0.5);
  feeler(c, 27, 10, 21, 6, 16, 8, 'A');
};

D.eupholus = (c) => { // Sapphire Bunker: banded cyan armored weevil with clubbed snout
  clawFoot(c, 22, 31, 10, 21, 8, 30, 3);
  clawFoot(c, 24, 46, 14, 52, 14, 59, 3);
  c.ell(M, 45, 10.5, 13, 'B', false);
  [38, 45, 52].forEach((y) => c.line(22, y, 41, y, 'A', 2, false));
  c.poly([[20, 25], [43, 25], [46, 34], [17, 34]], 'B', false);
  c.ell(M, 18, 6, 5.5, 'B', false);
  c.line(M, 19, M, 29, 'A', 3, false);
  eyes(c, 27.5, 17, 2.0);
  feeler(c, 28, 25, 18, 19, 13, 23, 'A');
};

D.pachyrhynchus = (c) => { // Easter Egg Weevil: glossy rounded gem shell studded with glowing crystal spots
  c.line(23, 30, 10, 21, 'D', 3); c.line(10, 21, 8, 35, 'D', 2);
  clawFoot(c, 23, 47, 13, 52, 13, 59, 3);
  c.ell(M, 43, 15.5, 14, 'B', false);
  for (const [x, y] of [[22, 37], [32, 43], [24, 50]]) c.ell(x, y, 2.6, 2.6, 'A');
  c.ell(M, 25, 8, 6, 'B', false);
  c.ell(M, 15, 6, 5, 'B', false);
  c.line(M, 16, M, 31, 'D', 4, false);
  eyes(c, 27.5, 14, 2.0);
};

D.platymeris = (c) => { // Two-spotted Assassin: predatory crouching hunter with wicked beak & bright target spots
  clawFoot(c, 23, 32, 12, 23, 10, 32, 3);
  clawFoot(c, 23, 45, 14, 50, 15, 57, 3);
  c.ell(M, 43, 12, 12, 'B', false);
  c.ell(25, 42, 3.2, 3.2, 'A');
  c.ell(M, 29, 8, 6, 'B', false);
  c.ell(M, 19, 5.5, 6, 'B', false);
  c.line(M, 23, M, 31, 'A', 2, false); // piercing stylet
  eyes(c, 28, 17, 1.9, 0.8);
  feeler(c, 28, 14, 21, 7, 14, 10);
};

D.acanthaspis = (c) => { // Ant-cloak Assassin: stealthy ninja carrying a spiky backpack of fallen foes
  clawFoot(c, 23, 34, 13, 25, 11, 33, 2);
  clawFoot(c, 23, 46, 14, 51, 15, 57, 2);
  c.ell(M, 42, 14, 13, 'D', false);
  for (const [x, y] of [[24, 34], [38, 35], [22, 43], [40, 44], [27, 50], [36, 49]]) c.ell(x, y, 3.2, 2.6, 'L', false);
  c.ell(M, 41, 8, 8, 'B', false);
  c.ell(M, 27, 7, 6, 'B', false);
  c.ell(M, 18, 5.5, 5.5, 'B', false);
  eyes(c, 28, 17, 1.9, 0.6);
  feeler(c, 28, 13, 22, 7, 16, 10, 'A');
};

D.helicopsyche = (c) => { // Snail-case Caddisfly: bashful little bug curled inside a massive ammonite shell
  clawFoot(c, 24, 36, 16, 29, 14, 36, 2);
  clawFoot(c, 24, 48, 17, 52, 18, 57, 2);
  c.ell(M, 41, 15, 14, 'B', false);
  c.ell(M, 41, 10, 9, 'L', false);
  c.ell(M, 41, 5, 5, 'A', false);
  c.ell(M, 21, 7.5, 6.5, 'B', false);
  eyes(c, 27.5, 20, 2.0);
  feeler(c, 27, 15, 18, 7, 10, 11);
};

D.chrysochroa = (c) => { // Yamato Tamamushi: sleek jewel bullet with magenta-rimmed iridescent wing plates
  wingsBack(c, 27, 28, [[11, 16], [10, 36], [23, 42]], 'W');
  clawFoot(c, 25, 34, 16, 27, 15, 35, 2);
  clawFoot(c, 25, 46, 18, 51, 18, 57, 2);
  c.ell(M, 42, 10, 15, 'B', false);
  c.line(25, 30, 25, 52, 'A', 2);
  c.ell(M, 25, 8, 6, 'B', false);
  c.ell(M, 17, 6.5, 5, 'B', false);
  eyes(c, 27.5, 16, 2.0);
  feeler(c, 27, 13, 20, 7, 14, 9);
};

D.lamprima = (c) => { // Golden Stag: swaggering brawler flexing giant golden pincer-antlers
  c.line(25, 18, 13, 10, 'A', 3); c.line(13, 10, 17, 4, 'A', 2); c.line(13, 10, 9, 13, 'A', 2);
  clawFoot(c, 24, 33, 11, 27, 9, 36, 3);
  clawFoot(c, 25, 47, 13, 52, 12, 59, 3);
  c.ell(M, 46, 10.5, 10.5, 'B', false);
  c.poly([[20, 27], [43, 27], [41, 36], [22, 36]], 'B', false);
  c.ell(M, 21, 8.5, 5.5, 'B', false);
  eyes(c, 27.5, 20, 2.0, 0.8);
};

D.onymacris = (c) => { // Fog-basking Beetle: grumpy desert tank perched tall on long stilt legs
  c.line(23, 35, 13, 25, 'D', 2); c.line(13, 25, 11, 36, 'D', 2);
  clawFoot(c, 23, 46, 14, 51, 14, 58, 2);
  c.ell(M, 40, 13, 13, 'B', false);
  for (const x of [24, 28]) c.line(x, 30, x, 50, 'A', 1);
  c.ell(M, 26, 9, 6, 'B', false);
  c.ell(M, 19, 6.5, 5, 'B', false);
  eyes(c, 27.5, 19, 2.0);
};

D.brachinus = (c) => { // Bombardier Beetle: fiery cannon-butt beetle puffing volatile steam
  c.ell(19, 51, 4, 3, 'A'); c.ell(25, 55, 4.5, 3, 'L');
  clawFoot(c, 24, 32, 14, 24, 12, 31, 2);
  clawFoot(c, 24, 45, 16, 50, 17, 57, 2);
  c.ell(M, 42, 11, 12, 'B', false);
  c.ell(M, 28, 7.5, 6, 'A', false);
  c.ell(M, 19, 6.5, 5.5, 'A', false);
  eyes(c, 27.5, 18, 2.0, 0.7);
  feeler(c, 28, 14, 21, 7, 15, 9);
};

D.phrixothrix = (c) => { // Railroad Worm: glowing armored locomotive wyrm with red twin headlights
  for (const [cx, y, rx] of [[25, 52, 9], [36, 43, 8.5], [27, 34, 8], [35, 25, 7.5]]) {
    c.ell(cx, y, rx, 5.5, 'B', false);
    c.ell(cx - rx + 2, y, 2.2, 2.2, 'L', false);
    c.ell(cx + rx - 2, y, 2.2, 2.2, 'L', false);
  }
  c.line(20, 56, 16, 60, 'D', 2);
  c.ell(M, 15, 8.5, 6, 'D', false);
  c.ell(25, 11, 2.3, 2.3, 'A');
  eyes(c, 27.5, 15, 2.0);
};

D.macrodontia = (c) => { // Sabertooth Longhorn: sweeping back-swept giant antennae + twin colossal saw-jaws
  feeler(c, 27, 17, 13, 7, 6, 18, 'D');
  clawFoot(c, 23, 32, 13, 24, 11, 32, 3);
  clawFoot(c, 23, 46, 15, 51, 16, 57, 3);
  c.ell(M, 41, 12, 14, 'B', false);
  c.line(26, 30, 26, 52, 'L', 2);
  c.ell(M, 26, 10, 6, 'B', false);
  c.ell(M, 18, 7.5, 5, 'B', false);
  c.line(27, 15, 20, 4, 'A', 3); c.line(20, 4, 26, 3, 'A', 2);
  eyes(c, 27.5, 18, 2.0, 0.8);
};

D.sagra = (c) => { // Frog-legged Beetle: muscular emerald sprinter with colossal bowed frog-thighs
  c.line(24, 43, 10, 36, 'B', 5); c.line(10, 36, 9, 53, 'B', 4); c.line(9, 53, 14, 57, 'D', 2);
  clawFoot(c, 24, 30, 15, 23, 14, 30, 2);
  c.ell(M, 39, 11, 13, 'B', false);
  c.ell(M, 25, 8.5, 6, 'B', false);
  c.ell(M, 17, 6.5, 5, 'B', false);
  eyes(c, 27.5, 16, 2.0, 0.6);
  feeler(c, 28, 12, 21, 6, 15, 8);
};

D.manticora = (c) => { // Giant Tiger Beetle: hunched shadow-beast snapping oversized white-edged jaws
  clawFoot(c, 22, 32, 11, 22, 9, 31, 3);
  clawFoot(c, 22, 46, 12, 51, 13, 57, 3);
  c.ell(M, 42, 12, 13, 'B', false);
  c.ell(M, 27, 9, 6, 'B', false);
  c.ell(M, 19, 8, 6, 'B', false);
  c.line(27, 14, 19, 6, 'A', 3); c.line(19, 6, 28, 4, 'A', 2);
  eyes(c, 27, 19, 2.1, 0.9);
};

D.heteropteryx = (c) => { // Jungle Nymph: massive thorny lime-green colossus with twin rose-pink wing shields
  wingsBack(c, 26, 32, [[13, 25], [14, 44], [26, 46]], 'A');
  clawFoot(c, 23, 31, 12, 24, 10, 33, 3);
  clawFoot(c, 22, 46, 11, 52, 13, 58, 3);
  c.ell(M, 44, 13, 13, 'B', false);
  c.ell(M, 28, 8, 8, 'B', false);
  c.ell(M, 17, 6.5, 5.5, 'B', false);
  for (const y of [25, 36, 47]) c.sym(20, y, 'A');
  eyes(c, 27.5, 17, 2.0, 0.7);
  feeler(c, 28, 12, 22, 6, 17, 8);
};

D.mantispa = (c) => { // Mantidfly: golden winged assassin raising huge scythe forelimbs
  wingsBack(c, 27, 28, [[7, 14], [5, 28], [22, 34]], 'W');
  c.line(26, 28, 14, 34, 'B', 3); c.line(14, 34, 17, 20, 'A', 3);
  clawFoot(c, 25, 45, 16, 51, 17, 57, 2);
  c.ell(M, 43, 9, 12, 'B', false);
  c.line(M, 33, M, 21, 'B', 5, false);
  c.poly([[23, 13], [40, 13], [31.5, 22]], 'B', false);
  eyes(c, 26.5, 14, 2.1, 0.7);
};

D.nemoptera = (c) => { // Spoon-winged Lacewing: butterfly-gold glider trailing twin long spoon ribbons
  wingsBack(c, 27, 28, [[6, 18], [8, 36], [26, 38]], 'L');
  c.line(27, 38, 13, 56, 'D', 1); c.ell(11, 56, 3.8, 3, 'B');
  clawFoot(c, 25, 45, 18, 51, 18, 57, 2);
  c.ell(M, 40, 8, 12, 'B', false);
  c.ell(M, 25, 6.5, 5, 'B', false);
  c.ell(M, 18, 5.5, 4.5, 'B', false);
  eyes(c, 28, 18, 1.9);
  feeler(c, 28, 14, 22, 6, 17, 8);
};

D.pseudocreobotra = (c) => { // Spiny Flower Mantis: pastel petal-mantis flashing hypnotic spiral eyespots
  wingsBack(c, 26, 31, [[8, 22], [9, 44], [26, 46]], 'L');
  c.ell(17, 34, 4.5, 4.5, 'A'); c.ell(17, 34, 2, 2, 'L');
  c.line(26, 30, 16, 35, 'B', 3); c.line(16, 35, 19, 22, 'A', 2);
  clawFoot(c, 25, 46, 17, 52, 18, 57, 2);
  c.ell(M, 43, 10, 12, 'B', false);
  c.line(M, 33, M, 21, 'B', 5, false);
  c.poly([[23, 12], [40, 12], [31.5, 21]], 'B', false);
  eyes(c, 26.5, 13, 2.0);
};

D.deroplatys = (c) => { // Giant Dead Leaf Mantis: broad jagged autumn-leaf hood + hooded ninja stance
  c.poly([[20, 22], [43, 22], [47, 37], [38, 42], [25, 42], [16, 37]], 'B', false);
  c.line(25, 29, 13, 35, 'B', 3); c.line(13, 35, 16, 21, 'D', 2);
  clawFoot(c, 24, 47, 16, 52, 17, 57, 2);
  c.ell(M, 45, 11, 11, 'B', false);
  c.poly([[24, 12], [39, 12], [31.5, 21]], 'L', false);
  eyes(c, 27, 14, 1.9, 0.7);
};

D.empusa = (c) => { // Conehead Mantis: alien crown-horned mystic with feathery plumes
  c.line(26, 31, 15, 36, 'B', 3); c.line(15, 36, 18, 22, 'A', 2);
  clawFoot(c, 25, 46, 17, 52, 18, 57, 2);
  c.ell(M, 44, 10, 12, 'B', false);
  c.line(M, 34, M, 22, 'B', 5, false);
  c.poly([[24, 15], [39, 15], [31.5, 23]], 'B', false);
  c.poly([[29, 15], [34, 15], [31.5, 4]], 'A', false);
  feeler(c, 28, 12, 20, 6, 14, 9, 'A');
  eyes(c, 27, 16, 2.0);
};

D.polyphylla = (c) => { // Pine Chafer: marbled russet beetle waving giant fanned antenna plumes
  c.line(27, 15, 16, 9, 'D', 2);
  for (let i = 0; i < 4; i++) c.line(16, 9, 6 + i * 2, 4 + i * 3.2, 'L', 2);
  clawFoot(c, 23, 33, 12, 26, 10, 35, 3);
  clawFoot(c, 24, 47, 13, 53, 12, 59, 3);
  c.ell(M, 41, 13, 14, 'B', false);
  for (const [x, y] of [[25, 35], [29, 43], [23, 48]]) c.ell(x, y, 2.5, 1.9, 'L');
  c.ell(M, 26, 10, 6, 'B', false);
  c.ell(M, 18, 7, 5.5, 'B', false);
  eyes(c, 27.5, 18, 2.0);
};

D.phanaeus = (c) => { // Rainbow Scarab: armored crimson-emerald dung knight with tall curved rhino horn
  c.poly([[23, 28], [10, 21], [8, 31], [15, 33]], 'L', false);
  clawFoot(c, 23, 47, 13, 52, 14, 58, 3);
  c.ell(M, 44, 14, 12, 'B', false);
  c.ell(M, 30, 12, 7.5, 'L', false);
  c.ell(M, 21, 7.5, 5.5, 'B', false);
  c.poly([[28, 20], [35, 20], [34, 4], [29, 8]], 'A', false);
  eyes(c, 27.5, 21, 2.0, 0.7);
};

D.lethocerus = (c) => { // Giant Water Bug: broad swamp tyrant raising twin hooked grappling claws
  c.line(24, 30, 12, 23, 'D', 3); c.line(12, 23, 16, 13, 'A', 2);
  clawFoot(c, 23, 46, 14, 51, 15, 57, 3);
  c.ell(M, 42, 13, 14, 'B', false);
  c.line(M, 30, M, 54, 'D', 1, false);
  c.ell(M, 27, 10, 6, 'B', false);
  c.ell(M, 19, 6.5, 5, 'B', false);
  eyes(c, 27, 19, 2.2, 0.7);
};

D.sphaerocoris = (c) => { // Picasso Bug: round jewel-shield beetle painted in bold cobalt & gold rings
  clawFoot(c, 20, 44, 15, 49, 16, 56, 2);
  c.ell(M, 39, 19, 16, 'B', false);
  for (const [x, y] of [[21, 32], [M, 41], [22, 47]]) { c.ell(x, y, 3.3, 3.3, 'A'); c.ell(x, y, 1.5, 1.5, 'L'); }
  c.ell(M, 22, 12, 5.5, 'L', false);
  c.ell(M, 17, 7, 4.5, 'B', false);
  eyes(c, 27.5, 17, 2.0);
};

D.pheropsophus = (c) => { // Asian Bombardier ("Artillery Dragon"): hazard-striped predator venting a blasting turret
  c.ell(19, 51, 4.5, 3.5, 'A'); c.ell(25, 56, 5, 3.2, 'L');
  clawFoot(c, 23, 31, 12, 22, 10, 30, 3);
  clawFoot(c, 23, 45, 13, 50, 14, 57, 3);
  c.ell(M, 41, 12, 13, 'B', false);
  c.ell(26, 36, 3.2, 3.2, 'A'); c.ell(26, 47, 2.8, 2.8, 'A');
  c.ell(M, 26, 8, 6, 'A', false);
  c.ell(M, 17, 7, 5.5, 'B', false);
  c.line(27, 13, 23, 8, 'A', 2);
  eyes(c, 27.5, 17, 2.0, 0.8);
};

D.melanophila = (c) => { // Black Fire Beetle: ember-eyed stealth jet with swept wings & glowing heat sensors
  wingsBack(c, 27, 27, [[5, 37], [13, 55], [25, 43]], 'W');
  clawFoot(c, 26, 47, 20, 54, 22, 59, 2);
  c.poly([[M, 16], [23, 30], [26, 55], [37, 55], [40, 30]], 'B', false);
  c.ell(24, 31, 2.2, 2.2, 'A'); // infrared pit
  c.ell(M, 17, 5.5, 5, 'B', false);
  eyes(c, 27.5, 17, 2.0, 0.7);
  feeler(c, 28, 12, 22, 5, 15, 6);
};

D.solenopsis = (c) => { // Red Imported Fire Ant: fierce fiery trooper with bulbous shining abdomen & raised jaws
  clawFoot(c, 24, 30, 13, 23, 11, 31, 2);
  clawFoot(c, 24, 44, 15, 50, 16, 57, 2);
  c.ell(M, 44, 11, 11, 'B', false);
  c.ell(M, 31, 6, 6, 'B', false);
  c.ell(M, 18, 8, 6.5, 'B', false);
  c.line(27, 13, 23, 7, 'A', 2);
  eyes(c, 27.5, 17, 2.0, 0.7);
  feeler(c, 27, 13, 19, 6, 14, 11);
};

D.pyrrhocoris = (c) => { // Firebug: bright scarlet-and-ink mask shield bug
  clawFoot(c, 22, 31, 11, 23, 9, 33, 2);
  clawFoot(c, 23, 45, 13, 51, 15, 58, 2);
  c.poly([[M, 23], [15, 35], [22, 55], [41, 55], [48, 35]], 'B', false);
  c.ell(24, 39, 3.2, 3.2, 'A'); c.ell(M, 47, 4.5, 3, 'A', false);
  c.ell(M, 26, 10, 5.5, 'A', false);
  c.ell(M, 17, 5.5, 5, 'A', false);
  eyes(c, 27.5, 17, 2.0);
  feeler(c, 28, 12, 22, 4, 15, 6);
};

D.brevisana = (c) => { // Shrill Thorntree Cicada: broad-shouldered sonic boomer with flared glass speaker-wings
  wingsBack(c, 26, 26, [[6, 20], [5, 44], [19, 55], [27, 46]], 'W');
  clawFoot(c, 24, 31, 15, 24, 14, 31, 2);
  clawFoot(c, 24, 45, 17, 51, 18, 57, 2);
  c.ell(M, 42, 9, 13, 'B', false);
  for (let y = 35; y <= 49; y += 5) c.line(24, y, 39, y, 'A', 2, false);
  c.ell(M, 27, 11, 7, 'B', false);
  c.ell(M, 18, 10, 5.5, 'D', false);
  c.ell(M, 15, 2, 2, 'A', false);
  eyes(c, 26.5, 18, 2.2);
};

D.micronecta = (c) => { // Lesser Water Boatman: tiny wide-eyed pond paddler waving huge oar-arms
  c.line(24, 36, 8, 30, 'D', 2); c.ell(7, 30, 4, 2, 'A');
  clawFoot(c, 24, 47, 16, 52, 16, 57, 2);
  c.ell(M, 42, 10, 12, 'B', false);
  c.ell(M, 27, 9, 6, 'B', false);
  c.ell(M, 19, 7, 5.5, 'B', false);
  eyes(c, 27.5, 18, 2.2);
};

D.bertholdia = (c) => { // Grote's Bertholdia: fluffy tiger-moth fighter jet with glowing wing windows
  wingsBack(c, 28, 28, [[5, 22], [6, 44], [24, 46]], 'B');
  c.ell(16, 34, 4.5, 3, 'W');
  clawFoot(c, 25, 45, 18, 51, 18, 57, 2);
  c.ell(M, 41, 8, 13, 'L', false);
  c.ell(M, 25, 7, 6, 'B', false);
  c.ell(M, 17, 6, 5, 'D', false);
  feeler(c, 28, 13, 21, 5, 14, 7, 'A');
  eyes(c, 27.5, 17, 2.0);
};

D.gromphadorhina = (c) => { // Hissing Cockroach: heavy horned-hood juggernaut plated like tank armor
  clawFoot(c, 22, 34, 13, 26, 11, 34, 3);
  clawFoot(c, 22, 47, 14, 52, 15, 57, 3);
  c.ell(M, 43, 13, 13, 'B', false);
  for (let y = 36; y <= 50; y += 5) c.line(21, y, 42, y, 'D', 1, false);
  c.ell(M, 27, 11, 8, 'D', false);
  c.ell(25, 24, 2.8, 2.2, 'A');
  c.ell(M, 18, 6, 5, 'D', false);
  eyes(c, 28, 18, 1.9, 0.5);
  feeler(c, 28, 14, 18, 5, 9, 9);
};

D.gryllotalpa = (c) => { // Mole Cricket: burly bulldozer lifting giant serrated digging-shovels
  c.line(25, 30, 15, 24, 'B', 4);
  c.poly([[16, 18], [8, 18], [7, 28], [13, 32], [17, 27]], 'A');
  clawFoot(c, 24, 47, 16, 52, 16, 57, 3);
  c.ell(M, 44, 10, 12, 'L', false);
  c.ell(M, 29, 9, 8, 'B', false);
  c.ell(M, 18, 6, 5, 'B', false);
  eyes(c, 27.5, 18, 2.0);
  feeler(c, 27, 14, 21, 7, 16, 9);
};

D.dytiscus = (c) => { // Great Diving Beetle: sleek torpedo-beetle with gold-rimmed wing plates & grappling jaws
  clawFoot(c, 23, 31, 13, 23, 12, 31, 2);
  c.line(23, 46, 10, 50, 'D', 3); c.ell(9, 51, 3.5, 2, 'A');
  c.ell(M, 41, 14.5, 14, 'A', false);
  c.ell(M, 41, 12.8, 13, 'B', false);
  c.ell(M, 26, 10, 6, 'B', false);
  c.ell(M, 18, 6.5, 5, 'B', false);
  c.line(27, 13, 23, 7, 'A', 2);
  eyes(c, 27.5, 18, 2.0, 0.6);
};

D.notonecta = (c) => { // Common Backswimmer: streamlined rowboat-bug sweeping twin crimson-tipped oars
  c.line(24, 38, 7, 32, 'D', 2); c.ell(7, 32, 4, 2, 'A');
  clawFoot(c, 24, 48, 16, 52, 17, 57, 2);
  c.ell(M, 42, 11, 13, 'B', false);
  c.ell(M, 27, 9, 6, 'B', false);
  c.ell(M, 19, 7, 5.5, 'L', false);
  eyes(c, 27.5, 18, 2.2);
};

D.gyrinus = (c) => { // Whirligig Beetle: glossy navy-chrome hydroplane with split goggles
  c.poly([[18, 43], [6, 40], [5, 48], [15, 50]], 'D', false);
  c.poly([[20, 34], [11, 27], [9, 34]], 'D', false);
  c.ell(M, 42, 17, 10, 'B', false);
  c.ell(M, 33, 12, 6, 'B', false);
  c.ell(M, 25, 8, 5, 'B', false);
  c.ell(24, 25, 2.4, 2.6, 'A');
  eyes(c, 27.5, 24, 2.0);
};

D.halobates = (c) => { // Sea Skater: sleek ocean strider skimming on four outrigger hydrofoil legs
  c.line(24, 28, 10, 17, 'D', 2); c.line(10, 17, 6, 22, 'A', 1);
  c.line(23, 40, 7, 41, 'D', 2); c.line(7, 41, 6, 55, 'D', 2);
  c.ell(M, 39, 9, 12, 'B', false);
  c.ell(M, 38, 4.5, 7, 'L', false);
  c.ell(M, 22, 6, 5.5, 'B', false);
  eyes(c, 27.5, 21, 2.0);
  feeler(c, 28, 17, 22, 10, 16, 12);
};

D.phloeodes = (c) => { // Diabolical Ironclad Beetle: massive studded boulder-beast with jagged iron plates
  clawFoot(c, 21, 33, 11, 26, 10, 35, 3);
  clawFoot(c, 21, 47, 12, 52, 13, 58, 3);
  c.ell(M, 41, 15, 14, 'B', false);
  for (const [x, y] of [[24, 32], [22, 41], [25, 49], [M, 37], [M, 46]]) c.ell(x, y, 2.3, 2, 'A');
  c.ell(M, 25, 11, 7, 'B', false);
  c.ell(M, 17, 7, 5, 'D', false);
  eyes(c, 27.5, 17, 1.9, 0.8);
};

D.photuris = (c) => { // Photuris Firefly: sly dusk hunter lifting wing cases to flash a neon tail-beacon
  wingsBack(c, 27, 25, [[6, 14], [4, 36], [22, 41]], 'B');
  clawFoot(c, 25, 32, 17, 25, 16, 33, 2);
  c.ell(M, 40, 8.5, 10, 'D', false);
  c.ell(M, 52, 9.5, 7, 'A', false); // bright signal lantern
  c.ell(M, 25, 7, 5.5, 'B', false);
  c.ell(M, 17, 5.5, 5, 'L', false);
  eyes(c, 27.5, 17, 2.0);
  feeler(c, 27, 13, 21, 5, 14, 7);
};

D.arachnocampa = (c) => { // New Zealand Glowworm: cave wyrm under hanging sticky silk threads with a cyan tail lamp
  for (const [x, h] of [[8, 26], [14, 34], [20, 22]]) {
    c.line(x, 5, x, h, 'W', 1);
    for (let y = 10; y <= h; y += 6) c.ell(x, y, 1.3, 1.3, 'L');
  }
  clawFoot(c, 24, 47, 16, 52, 17, 57, 2);
  c.ell(M, 44, 11, 12, 'B', false);
  c.ell(M, 49, 7, 6, 'A', false); // 487nm glow lamp
  c.ell(M, 30, 8, 7, 'B', false);
  c.ell(M, 20, 7, 5.5, 'B', false);
  eyes(c, 27.5, 20, 2.0);
};

D.myrmeleon = (c) => { // Antlion: wide-bellied sand fiend snapping enormous curved trap-sickles
  clawFoot(c, 23, 33, 13, 25, 11, 33, 2);
  clawFoot(c, 22, 46, 13, 51, 14, 57, 2);
  c.ell(M, 44, 13, 12, 'B', false);
  for (let y = 37; y <= 50; y += 5) c.line(21, y, 42, y, 'D', 1, false);
  c.ell(M, 28, 7.5, 5.5, 'B', false);
  c.ell(M, 19, 6.5, 5, 'D', false);
  c.line(27, 15, 17, 9, 'A', 2); c.line(17, 9, 24, 4, 'A', 2);
  eyes(c, 27.5, 19, 2.0, 0.7);
};

D.odontomachus = (c) => { // Trap-jaw Ant: cocked-jaw speed demon holding serrated jaws open 180 degrees
  clawFoot(c, 24, 32, 14, 24, 12, 32, 2);
  clawFoot(c, 24, 45, 16, 51, 17, 57, 2);
  c.ell(M, 44, 10, 11, 'B', false);
  c.ell(M, 31, 6.5, 6, 'B', false);
  c.ell(M, 19, 7.5, 6, 'B', false);
  c.line(26, 15, 11, 11, 'A', 2); c.line(11, 11, 9, 7, 'A', 2);
  eyes(c, 27.5, 19, 2.0, 0.8);
  feeler(c, 27, 14, 20, 6, 14, 9);
};

D.dasymutilla = (c) => { // Red Velvet Ant: fuzzy crimson-and-jet cow-killer brawling wasp
  clawFoot(c, 25, 26, 11, 19, 9, 27, 2);
  clawFoot(c, 24, 47, 12, 52, 13, 59, 3);
  c.ell(M, 47, 13.5, 11.5, 'A', false);
  c.line(19, 47, 44, 47, 'B', 3, false);
  c.ell(M, 33, 4, 4, 'B', false);
  c.ell(M, 25, 8.5, 5.5, 'A', false);
  c.ell(M, 16, 6.5, 5.5, 'B', false);
  eyes(c, 27.5, 16, 2.0, 0.8);
  feeler(c, 27, 11, 20, 4, 13, 8);
};

D.peruphasma = (c) => { // Black Beauty Stick Insect: obsidian stalker flaring scarlet vampire wings & golden eyes
  wingsBack(c, 26, 30, [[9, 22], [11, 41], [26, 43]], 'A');
  clawFoot(c, 23, 31, 11, 23, 9, 32, 2);
  clawFoot(c, 23, 47, 13, 52, 14, 58, 2);
  c.ell(M, 43, 10, 13, 'B', false);
  c.ell(M, 27, 6, 6, 'B', false);
  c.ell(M, 17, 6, 5.5, 'B', false);
  eyes(c, 27.5, 17, 2.1, 0.6);
  feeler(c, 28, 12, 21, 5, 15, 7);
};

D.ampulex = (c) => { // Emerald Cockroach Wasp: jewel-teal predator with ruby thighs & wicked stinger
  wingsBack(c, 27, 27, [[9, 16], [8, 34], [25, 39]], 'W');
  c.line(24, 33, 12, 26, 'A', 3); c.line(12, 26, 11, 34, 'D', 2);
  clawFoot(c, 24, 46, 15, 51, 16, 57, 2);
  c.ell(M, 43, 10, 11, 'B', false);
  c.poly([[30, 52], [33, 52], [31.5, 59]], 'A', false);
  c.ell(M, 30, 6.5, 6, 'B', false);
  c.ell(M, 18, 6.5, 5.5, 'B', false);
  eyes(c, 27.5, 18, 2.0, 0.8);
  feeler(c, 27, 13, 20, 5, 14, 8);
};

D.colobopsis = (c) => { // Exploding Ant: manic yellow-sludge gremlin bursting at the seams
  clawFoot(c, 24, 31, 14, 24, 12, 32, 2);
  clawFoot(c, 24, 46, 15, 51, 16, 57, 2);
  c.ell(M, 43, 13, 13, 'B', false);
  c.ell(M, 43, 8.5, 8.5, 'A', false); // glowing yellow autothysis tank
  c.ell(M, 29, 6, 5, 'B', false);
  c.ell(M, 18, 7, 6, 'B', false);
  eyes(c, 27.5, 18, 2.1, 0.5);
  feeler(c, 27, 13, 20, 6, 15, 9);
};

D.dryococelus = (c) => { // Lord Howe Island Stick Insect: towering obsidian dreadnought with spiked crusher thighs
  clawFoot(c, 25, 27, 17, 21, 16, 29, 2);
  c.line(25, 43, 15, 48, 'D', 4); c.line(15, 48, 17, 59, 'D', 3);
  c.sym(19, 45, 'A'); c.sym(17, 48, 'A');
  c.ell(M, 43, 9.5, 15, 'B', false);
  for (let y = 34; y <= 52; y += 5) c.line(23, y, 40, y, 'D', 1, false);
  c.ell(M, 25, 7, 7, 'B', false);
  c.ell(M, 15, 5.5, 5, 'B', false);
  eyes(c, 27.5, 15, 2.0, 0.7);
  feeler(c, 28, 10, 23, 3, 18, 5);
};

D.megachile = (c) => { // Wallace's Giant Bee: royal crowned bumble-titan with sweeping white wings & mega-jaws
  wingsBack(c, 27, 26, [[6, 14], [4, 34], [24, 40]], 'W');
  clawFoot(c, 23, 32, 13, 25, 12, 33, 3);
  clawFoot(c, 23, 46, 15, 51, 16, 57, 3);
  c.ell(M, 42, 13, 13, 'B', false);
  for (const y of [36, 44, 50]) c.line(21, y, 42, y, 'A', 2, false);
  c.ell(M, 27, 9.5, 7, 'L', false);
  c.ell(M, 17, 7, 5.5, 'B', false);
  c.line(26, 19, 21, 13, 'A', 3);
  eyes(c, 27.5, 17, 2.0, 0.8);
};

D.meganeura = (c) => { // Meganeura: prehistoric Carboniferous griffinfly spreading four huge netted sky-wings
  wingsBack(c, 28, 25, [[4, 12], [4, 24], [27, 31]], 'W');
  wingsBack(c, 28, 32, [[5, 32], [5, 44], [27, 38]], 'W');
  c.ell(8, 18, 2.5, 1.5, 'A'); c.ell(9, 38, 2.5, 1.5, 'A');
  clawFoot(c, 25, 44, 17, 51, 18, 57, 2);
  c.ell(M, 42, 8.5, 14, 'B', false);
  for (let y = 34; y <= 50; y += 5) c.line(25, y, 38, y, 'A', 1, false);
  c.ell(M, 26, 7.5, 6.5, 'B', false);
  c.ell(M, 16, 7, 5.5, 'D', false);
  eyes(c, 26.5, 16, 2.5);
};

D.menacanthus = (c) => { // Turkey Louse: feisty Thanksgiving pilgrim louse with buckle hat & crimson wattle
  clawFoot(c, 23, 34, 13, 27, 11, 35, 2);
  clawFoot(c, 23, 47, 15, 52, 16, 57, 2);
  c.ell(M, 42, 13, 12, 'B', false);
  for (let y = 37; y <= 47; y += 5) c.line(21, y, 42, y, 'D', 1, false);
  c.ell(M, 29, 9, 6, 'B', false);
  c.ell(M, 21, 7, 5.5, 'B', false);
  c.ell(M, 26, 2, 2.8, 'A', false); // turkey wattle
  c.ell(M, 14, 9.5, 2, 'D', false); // pilgrim brim
  c.ell(M, 10, 6, 4.5, 'D', false); // crown
  c.ell(M, 14, 2.2, 1.6, 'A', false); // buckle
  eyes(c, 27.5, 21, 2.0);
};

export const STAGE_ONE = D;

/** Draw a Stage I creature (larval hatchling if `L.young`, otherwise species retro pose). */
export function drawStageOne(c, L) {
  if (L.young && LARVAE[L.kind]) {
    LARVAE[L.kind](c, L);
    return true;
  }
  const fn = D[L.id];
  if (!fn) return false;
  fn(c, L);
  return true;
}
