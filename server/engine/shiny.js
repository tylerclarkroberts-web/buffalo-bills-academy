// Shiny bugs (1 in 64): deterministic, purely cosmetic alternate colour palettes and sparkles.
// Curated palettes cover headline chase monsters, late bloomers, and iconic species; the rest get a
// deterministic high-contrast hue shift with boosted saturation and a complementary gold/cyan accent.

export const SHINY_ODDS = 64;

function hash32(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
