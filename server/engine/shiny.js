// Shiny bugs (1 in 64): deterministic, purely cosmetic alternate colour palettes and sparkles.
// Curated palettes cover headline chase monsters, late bloomers, and iconic species; the rest get a
// deterministic high-contrast hue shift with boosted saturation and a complementary gold/cyan accent.
import { rng as mulberry32 } from './maze.js';
import { seedOf as hash32 } from './fight.js';

export const SHINY_ODDS = 64;

/** Deterministic 1-in-64 roll from a domain-separated seed key. */
export function isShinySeed(key) {
  if (!key) return false;
  const r = mulberry32(hash32(`shiny:v1:${key}`))();
  return r * SHINY_ODDS < 1;
}

// Curated GBA/GBC-style shiny palettes: [outline, dark, base, light, accent].
export const SHINY_PALS = {
  pheropsophus: ['#120a18', '#222638', '#3c445c', '#7684a8', '#ffd83a'], // Charcoal & gold Charizard-style
  brachinus: ['#0c1222', '#1c3a8a', '#3074e8', '#8ad0ff', '#ffe24a'],    // Blue flame bombardier
  meganeura: ['#14081c', '#4a1868', '#8a32c8', '#e08aff', '#ffe04a'],    // Royal violet fossil
  megachile: ['#0a1420', '#183c6a', '#2e78c8', '#90d8ff', '#ffd24a'],    // Cobalt & silver raid bee
  dryococelus: ['#140810', '#482048', '#8a3a7a', '#d888b8', '#6afff0'],  // Amethyst & cyan tree lobster
  macrodontia: ['#0c121e', '#263a5a', '#4a70a8', '#a0ccf4', '#ffd84a'],  // Steel-blue titan
  phloeodes: ['#061614', '#165242', '#269a74', '#7af4b8', '#ffd24a'],    // Radioactive jade fortress
  ampulex: ['#180614', '#6a124a', '#c82480', '#ff8ac8', '#7af6ff'],      // Magenta-chrome mind wasp
  colobopsis: ['#06161a', '#104a58', '#1ca0b0', '#70f8f0', '#ff4a9a'],   // Cyan sludge bomb
  brevisana: ['#1a060c', '#6a1428', '#c82844', '#ff808a', '#ffe85a'],    // Crimson shriek cicada
  arachnocampa: ['#160a1c', '#582078', '#a042d0', '#eca4ff', '#ffe85a'], // Bioluminescent violet
  peruphasma: ['#141418', '#484858', '#9898b0', '#eef0ff', '#ff2a5a'],   // Albino ghost & ruby wing
  halobates: ['#140c04', '#683810', '#c8721a', '#ffd060', '#ffffff'],    // Sun-gold ocean strider
  dytiscus: ['#1a0408', '#701218', '#c82428', '#ff7868', '#ffd83a'],     // Red Gyarados diving beetle
  lethocerus: ['#1c0606', '#781818', '#d43028', '#ff8868', '#ffe24a'],   // Crimson pond tyrant
  helicopsyche: ['#180804', '#7a2210', '#d84a1a', '#ffaa50', '#5af0ff'], // Fiery Gyarados hermit
  bocydium: ['#08141c', '#185078', '#2c96d8', '#88e0ff', '#ff5ac8'],     // Electric-blue satellite
  onymacris: ['#161206', '#5a4a1a', '#b8983a', '#fff098', '#6ae0ff'],    // Desert gold darkling
  pyrrhocoris: ['#0a0a18', '#222868', '#3c4cc8', '#8aa8ff', '#ffe24a'],  // Sapphire-blue firebug
  micronecta: ['#180618', '#681a6a', '#c438c0', '#ff9af8', '#5af0ff'],   // Neon pond-singer
  lamprima: ['#081020', '#1c428a', '#3678e0', '#90d0ff', '#ffe85a'],     // Cobalt stag
  trachelophorus: ['#0a0c1c', '#20307a', '#3a5ad8', '#98b8ff', '#ffd84a'], // Royal blue giraffe
  phanaeus: ['#140418', '#5a1270', '#b828c8', '#ff88f8', '#5af0ff'],     // Iridescent prism
  chrysochroa: ['#1a060c', '#7a1632', '#d8325a', '#ff98a8', '#ffe85a'],  // Ruby-gold jewel
  menacanthus: ['#0c1408', '#385c1a', '#70b83a', '#c8ff80', '#ffd84a'],  // Radioactive lime turkey louse
  arthropleura: ['#08101c', '#183668', '#2e68c4', '#86c2ff', '#ffe04a'], // Sapphire-cobalt & gold coal-train
  isotelus: ['#141210', '#58524a', '#b6aca0', '#f4efe6', '#ff4a7a'],     // Ivory-calcite & ruby lens trilobite
  hallucigenia: ['#161004', '#624610', '#be8c22', '#ffe078', '#5ef8ff'], // Gilded-gold & electric-opal spines
  titanomyrma: ['#04160e', '#105838', '#1ea86a', '#7cf4b8', '#ffd84a'],  // Imperial jade-emerald queen
  pseudopulex: ['#080c1c', '#1e2c74', '#3a54cc', '#94b0ff', '#ff4a68'],  // Midnight-cobalt & neon-blood flea
  chimerarachne: ['#141418', '#4a4a5c', '#9c9cb4', '#f0f2ff', '#ff2e68'], // Albino ghost-silk & crimson spider
  jaekelopterus: ['#1a0c04', '#6c3210', '#c8621c', '#ffb866', '#5af6ff'], // Bronze-leviathan & cyan claw
  pulmonoscorpius: ['#14061c', '#4c186e', '#9234cc', '#df92ff', '#ffe84a'], // Amethyst-void & gold stinger
  anomalocaris: ['#061616', '#125458', '#20a0a4', '#80f4f0', '#ffb83a'], // Bioluminescent abyssal-cyan radiodont
  hallucinochrysa: ['#17101d', '#443050', '#9069a4', '#ffc1f7', '#8effb0'],
  darwinylus: ['#071a23', '#0a4565', '#2b96c6', '#a1edff', '#ff8e4f'],
  ceratomyrmex: ['#08170c', '#17523a', '#22ae72', '#a4efb2', '#fea5e3'],
  kalligramma: ['#07161c', '#18495a', '#26aeba', '#d3f6e8', '#ff5678'],
  opabinia: ['#1d0f12', '#631c38', '#c43469', '#ff9c80', '#86f2fc'],
  callichimaera: ['#050f20', '#15275e', '#5444c2', '#9eacf4', '#f8f06a'],
  secondhand: ['#1c1304', '#713614', '#d4791e', '#fff5b4', '#65ddff'],
  uniontick: ['#101721', '#3a444f', '#758ca2', '#c4f0ff', '#ff4e43'],
  euphoberia: ['#190b17', '#632147', '#ba4a80', '#ffe595', '#72fff0'],
  mazothairos: ['#08102c', '#293168', '#586edd', '#a5fffb', '#f998af'],
  eophyllium: ['#24101a', '#611332', '#cd2859', '#ffda8c', '#73e8ff'],
  archaboilus: ['#1d0c2c', '#632768', '#b94fd1', '#f6bdea', '#a6fc63'],
  cascoplecia: ['#1a1214', '#74410b', '#c08114', '#fffbc0', '#55ff80'],
  aethiocarenus: ['#081a10', '#144538', '#169679', '#d0ff97', '#ff6590'],
  mesophyletis: ['#15162e', '#344d77', '#899fcf', '#f3ffff', '#f886ea'],
  jeholopsyche: ['#101423', '#2a4384', '#4992e0', '#92ffe2', '#ffff9d'],
  marrella: ['#230516', '#76273d', '#df7665', '#ffffbe', '#81daff'],
  wiwaxia: ['#0b131f', '#12416a', '#269ea6', '#d5ffb1', '#fc948a'],
  aegirocassis: ['#200d1a', '#5d203d', '#c44d71', '#fbd0a8', '#ffec70'],
  tokummia: ['#101128', '#412080', '#8e43cd', '#ffd7f5', '#69fbfc'],
  mongolarachne: ['#021e28', '#145164', '#21aba8', '#a1ffe7', '#f557a2'],
  gigatitan: ['#100b2c', '#47338f', '#994cd5', '#ffacd4', '#71e8ff'],
  mazoscolopendra: ['#101615', '#165549', '#319f71', '#9aeace', '#fbb3ff'],
  rhyniella: ['#200d0c', '#763203', '#c37223', '#ffd670', '#c5ff67'],
  archaea: ['#061a1f', '#135352', '#3bb3a5', '#cdffed', '#ffc750'],
  megamonodontium: ['#131622', '#443769', '#8763b8', '#e0d7ff', '#7bfdee'],
  douglassarachne: ['#170616', '#762339', '#de4869', '#ffc5b5', '#5af9dc'],
  sirenobethylus: ['#031615', '#165135', '#1a936e', '#bcffbc', '#fe9cc4'],
  deinocroton: ['#0e112a', '#203c6c', '#437ecc', '#cafaff', '#f83b6b'],
  meganeuropsis: ['#280e12', '#7a1f1a', '#d6652c', '#ffde83', '#a4f9ed'],
  pambdelurion: ['#1e0925', '#5a1258', '#ba54c2', '#ffd5f9', '#dbf623'],
  pterygotus: ['#1e0c18', '#682048', '#c84b78', '#ffd2e4', '#4ef7e2'],
  brontoscorpio: ['#0c1824', '#1d4c6b', '#3896b8', '#c2f4ff', '#ff5e84'],
  hibbertopterus: ['#24120c', '#6e341c', '#c86e36', '#ffe4b4', '#5ef2d6'],
  hurdia: ['#220c1c', '#6a2054', '#c2529a', '#ffd4f2', '#ffe14a'],
  sanctacaris: ['#0c1f1a', '#1c5e4c', '#38b88e', '#c8ffea', '#ff7a4a'],
  clatrotitan: ['#1c0e28', '#522478', '#9c52cc', '#ecd0ff', '#5cffb0'],
  coxoplectoptera: ['#0c1624', '#1e426c', '#448cd4', '#cceaff', '#ff72b6'],
  dynastes: ['#0c1020', '#243a68', '#5280d0', '#ffe498', '#ff4d88'],
  goliathscorpio: ['#14081c', '#4c1464', '#a828c8', '#ffd2ff', '#4effd2'],
  acidpulex: ['#1a0814', '#581238', '#c82068', '#ff9ec8', '#66ff2e'],
  chrysomallon: ['#0a1218', '#1e4a6a', '#3b92c8', '#a8e2ff', '#ffd84a'],
  polymita: ['#0c1816', '#166a58', '#2ad09c', '#d0fff0', '#ff4a98'],
  conus: ['#160c1c', '#582078', '#a848d8', '#f0c8ff', '#58f0ff'],
  janthina: ['#1a1406', '#6e4e10', '#d4a024', '#fff4b4', '#ff5888'],
  cypraea: ['#140822', '#4c1c82', '#9e44f0', '#f0c8ff', '#58ffea'],
  papustyla: ['#1c0614', '#7a124a', '#e02888', '#ffb0dc', '#72ffea'],
};

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

function hsl(c) {
  const [r, g, b] = hex(c).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const C = (1 - Math.abs(2 * l - 1)) * s;
  const X = C * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - C / 2;
  const [r, g, b] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Returns the 5-color shiny palette `[outline, dark, base, light, accent]` for a species.
 * Preserves the photo bug (`steeze`) unchanged.
 */
export function shinyPal(pal, species = '') {
  if (!Array.isArray(pal) || species === 'steeze') return pal;
  if (SHINY_PALS[species]) return SHINY_PALS[species];
  const shift = 145 + (hash32(species || 'bug') % 70);
  return pal.map((c, i) => {
    if (i === 0 || typeof c !== 'string' || c[0] !== '#') return c;
    let [h, s, l] = hsl(c);
    if (s < 0.14) {
      // Near-achromatic body (black/grey/brown): lift into a crisp silver-blue or warm-gold shiny tint
      h = i === 4 ? (shift + 180) % 360 : shift;
      s = i === 4 ? 0.85 : 0.48;
      l = i === 1 ? Math.max(0.2, l) : i === 2 ? Math.max(0.38, l) : i === 3 ? Math.max(0.68, l) : Math.max(0.55, l);
    } else {
      h += i === 4 ? shift + 165 : shift;
      s = Math.min(1, Math.max(0.5, s * 1.25));
      if (i === 1) l = Math.max(0.16, Math.min(0.36, l));
      if (i === 2) l = Math.max(0.36, Math.min(0.60, l));
      if (i === 3) l = Math.max(0.65, Math.min(0.86, l));
      if (i === 4) l = Math.max(0.55, Math.min(0.78, l));
    }
    return fromHsl(h, s, l);
  });
}
