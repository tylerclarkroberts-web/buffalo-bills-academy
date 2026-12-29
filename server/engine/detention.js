// Bot Detention: the pure parts. Proof thresholds, the Back Room's per-incident puzzle, and the hand-drawn
// pictures that carry every clue. No I/O here (server/detention.js owns the state and turns SVG into pixels).

export const RULES = {
  signalMs: 60 * 60_000,      // automation evidence fades after an hour
  failMs: 30 * 60_000,        // missed checks fade after half an hour
  checkMs: 90_000,            // time to answer once the check is actually on screen
  unseenMs: 10 * 60_000,      // a check nobody was shown is dropped, not counted
  ignoredAttempts: 25,        // ...unless that many plays were hammered at it
  ignoredAfterMs: 60_000,     // ...over at least this long
  passGraceMs: 10 * 60_000,   // no new check for a while after a pass
  refreshes: 3,
  failsWithProof: 2,          // missed checks + strong evidence
  failsAlone: 3,              // missed checks in a row after being flagged
  floodTrips: 20, floodMs: 60_000,
  paceTrips: 10, paceMs: 5 * 60_000,
  pasteTrips: 3,
  fastAnswerMs: 600, fastAnswers: 2,
  cadenceSamples: 60, cadenceCv: 0.025, cadenceMinMs: 120, cadenceMaxMs: 15_000,
  stageMs: 2500,              // nobody crosses the room faster than this
  retryMs: 1500, wrongLimit: 5, lockoutMs: 30_000,
};

export const STRONG = new Set(['flood', 'cadence', 'reaction', 'automation']);
export const SIGNAL_LABEL = {
  flood: 'automated request bursts', cadence: 'sustained robotic action cadence', reaction: 'impossible reaction time',
  automation: 'automation software in the browser', pacing: 'repeated speed-limit trips', paste: 'pasted typing tests',
};
export const SCRIPT_AGENT = /HeadlessChrome|PhantomJS|Selenium|Puppeteer|Playwright|python-requests|python-urllib|aiohttp|^curl\/|^wget\/|Go-http-client|node-fetch|^axios|^undici|^node$/i;

/** Metronome taps: many gaps, human speed, and almost no variation. People are never this tidy. */
export function robotic(times, rules = RULES) {
  if (times.length <= rules.cadenceSamples) return null;
  const gaps = times.slice(-rules.cadenceSamples - 1).map((t, i, a) => t - a[i - 1]).slice(1);
  const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  if (mean < rules.cadenceMinMs || mean > rules.cadenceMaxMs) return null;
  const cv = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length) / mean;
  return cv < rules.cadenceCv ? { ms: Math.round(mean), cv, n: gaps.length } : null;
}

/** The only two ways into the Back Room. `fails` and `signals` are already pruned to their windows. */
export function proven({ fails, signals, streak }, rules = RULES) {
  const strong = signals.some((s) => STRONG.has(s.kind));
  return (fails.length >= rules.failsWithProof && strong) || (streak >= rules.failsAlone && signals.length > 0);
}

export function evidenceSummary({ fails, signals }) {
  const n = fails.length;
  const what = signals.map((s) => (s.detail ? `${SIGNAL_LABEL[s.kind]} (${s.detail})` : SIGNAL_LABEL[s.kind]));
  return [`${n} missed verification check${n === 1 ? '' : 's'}`, ...what].join(' + ');
}

// ---------------- seeded randomness ----------------
export function rand(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (list, r) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const digits = (n, r) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');

export const SHAPES = ['star', 'moon', 'bell', 'key'];
export const BREAKERS = ['circle', 'triangle', 'square', 'star', 'moon'];
export const STAGES = ['cabinet', 'breakers', 'keypad'];

/** The answers for one incident. `gen` counts how often a stage was re-keyed after too many wrong tries. */
export function puzzle(seed, gen = {}) {
  const r = (stage, what) => rand(`${seed}:${stage}:${gen[stage] || 0}:${what}`);
  const order = shuffle(SHAPES, r('keypad', 'order'));
  const by = Object.fromEntries(SHAPES.map((s) => [s, digits(1, r('keypad', s))]));
  return {
    cabinet: digits(4, r('cabinet', 'tag')),
    breakers: shuffle(BREAKERS, r('breakers', 'order')),
    order, by,
    keypad: order.map((s) => by[s]).join(''),
  };
}

// ---------------- pictures (no <text>: every clue is strokes, so nothing is readable but the pixels) ----------------
const GLYPHS = [
  'M2 0L8 0L10 3L10 11L8 14L2 14L0 11L0 3Z', 'M2 3L6 0L6 14M2 14L10 14', 'M0 3L3 0L8 0L10 3L10 5L0 14L10 14',
  'M0 1L5 0L10 3L8 6L4 7L8 8L10 11L5 14L0 13', 'M8 14L8 0L0 10L10 10', 'M10 0L1 0L0 7L6 6L10 9L10 11L7 14L0 13',
  'M9 1L4 0L0 6L0 11L3 14L7 14L10 11L10 9L7 7L1 8', 'M0 0L10 0L4 14', 'M3 0L7 0L9 3L7 7L3 7L1 3ZM3 7L0 10L2 14L8 14L10 10L7 7',
  'M9 6L3 7L0 5L0 3L3 0L7 0L10 3L10 8L6 14L1 13',
];
const SHAPE_PATH = {
  circle: 'M10 0A10 10 0 1 1 9.9 0Z', triangle: 'M10 0L20 18L0 18Z', square: 'M1 1L19 1L19 19L1 19Z',
  star: 'M10 0L13 7L20 7L14 12L16 20L10 15L4 20L6 12L0 7L7 7Z', moon: 'M13 0A10 10 0 1 0 20 15A8 8 0 0 1 13 0Z',
  bell: 'M10 0C14 0 15 4 15 9L19 16L1 16L5 9C5 4 6 0 10 0ZM8 18L12 18', key: 'M5 4A5 5 0 1 0 5.1 4M9 9L20 9M16 9L16 15M20 9L20 14',
};
const f = (n) => n.toFixed(1);
const noise = (w, h, r, lines, dots, ink) => {
  let out = '';
  for (let i = 0; i < lines; i++) out += `<path d="M${f(r() * w)} ${f(r() * h)}Q${f(r() * w)} ${f(r() * h)} ${f(r() * w)} ${f(r() * h)}" fill="none" stroke="${ink}" stroke-width="${f(0.6 + r() * 1.4)}" opacity="${f(0.18 + r() * 0.25)}"/>`;
  for (let i = 0; i < dots; i++) out += `<circle cx="${f(r() * w)}" cy="${f(r() * h)}" r="${f(r() * 1.6)}" fill="${ink}" opacity="${f(0.1 + r() * 0.4)}"/>`;
  return out;
};
const digit = (d, x, y, s, r, ink, width = 3.2) => `<g transform="translate(${f(x + (r() - 0.5) * 5)} ${f(y + (r() - 0.5) * 8)}) rotate(${f((r() - 0.5) * 26)} ${5 * s} ${7 * s}) scale(${s}) skewX(${f((r() - 0.5) * 14)})"><path d="${GLYPHS[d]}" fill="none" stroke="${ink}" stroke-width="${f(width / s * 1.5)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const shape = (name, x, y, s, r, ink, fill = 'none') => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f((r() - 0.5) * 16)} ${10 * s} ${10 * s}) scale(${s})"><path d="${SHAPE_PATH[name]}" fill="${name === 'key' ? 'none' : fill}" stroke="${ink}" stroke-width="${f(3 / s)}" stroke-linejoin="round" stroke-linecap="round"/></g>`;
const svg = (w, h, bg, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg>`;
const row = (code, r, ink, x = 62, y = 44, gap = 55, s = 3.6) => [...code].map((d, i) => digit(+d, x + i * gap, y, s, r, ink)).join('');

/** A plain verification picture (the periodic human check). */
export function checkArt(code, seed) {
  const r = rand(`check:${seed}`);
  return svg(320, 140, '#e9e3d3', noise(320, 140, r, 7, 160, '#3b362c') + row(code, r, '#1d1a14', 56, 44, 58) + noise(320, 140, r, 3, 40, '#e9e3d3'));
}

export function stageArt(kind, seed, gen, p) {
  const stage = kind === 'monitor' ? 'cabinet' : kind === 'diagram' ? 'breakers' : 'keypad';
  const r = rand(`art:${seed}:${kind}:${gen[stage] || 0}`);
  if (kind === 'monitor') {
    let scan = '';
    for (let y = 0; y < 180; y += 4) scan += `<rect y="${y}" width="320" height="1.4" fill="#000" opacity=".35"/>`;
    // a figure in a booth holding up a placard
    const who = '<path d="M108 180C108 138 128 122 160 122S212 138 212 180Z" fill="#1e3a2a"/><circle cx="160" cy="34" r="23" fill="#24452f"/><circle cx="152" cy="31" r="3" fill="#9dffb8"/><circle cx="169" cy="31" r="3" fill="#9dffb8"/><path d="M146 43Q160 54 175 43" stroke="#9dffb8" stroke-width="2" fill="none"/>';
    return svg(320, 180, '#08140d', who + '<rect x="42" y="66" width="236" height="82" fill="#0f2417" stroke="#4c8a62" stroke-width="2"/>'
      + row(p.cabinet, r, '#a9f5bf', 62, 80, 55) + noise(320, 180, r, 6, 260, '#8fe0a8') + scan);
  }
  if (kind === 'diagram') {
    let body = noise(360, 120, r, 4, 90, '#5b5138');
    p.breakers.forEach((name, i) => {
      body += shape(name, 14 + i * 71, 44 + (r() - 0.5) * 12, 1.7, r, '#2a2418', '#2a2418');
      if (i < 4) body += `<path d="M${54 + i * 71} 60l20 0m-7 -6l7 6l-7 6" fill="none" stroke="#a3301f" stroke-width="3"/>`;
    });
    return svg(360, 120, '#d8ceb0', body);
  }
  if (kind === 'memo') {
    let body = noise(360, 110, r, 5, 90, '#5b5138');
    p.order.forEach((name, i) => { body += shape(name, 30 + i * 85, 36, 2, r, '#23201a'); });
    return svg(360, 110, '#eee6cf', body);
  }
  // stickers: what only the blacklight shows, scattered so position says nothing about order
  const spots = shuffle([[24, 22], [204, 16], [40, 122], [220, 130]], r);
  let body = noise(360, 220, r, 5, 140, '#8f7bff');
  SHAPES.forEach((name, i) => {
    const [x, y] = spots[i];
    body += shape(name, x, y + 12, 2.2, r, '#b6f7ff') + digit(+p.by[name], x + 68, y + 8, 3.8, r, '#d7ff7a');
  });
  return svg(360, 220, '#160b33', body);
}
