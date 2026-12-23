// The Foreman's math worksheet: twelve 9th-grade problems, about five minutes. Built from a seed on the server so one
// player always sees the same sheet; only the prompts ever leave the server (see server/leprechaunGold.js).

/** Small seeded generator (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sign = (n) => (n < 0 ? `\u2212 ${-n}` : `+ ${n}`);       // " + 3" / " − 3" after a term
const num = (n) => (n < 0 ? `\u2212${-n}` : String(n));          // a leading number
const SUP = '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079';
const sup = (n) => String(n).split('').map((d) => SUP[Number(d)]).join('');

export const QUESTION_COUNT = 12;

/** Twelve problems with their answers. Every answer is a single number. */
export function buildWorksheet(seed) {
  const r = rng(seed);
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const nz = (lo, hi) => { let v = 0; while (!v) v = int(lo, hi); return v; };
  const out = [];
  const add = (topic, text, answer) => out.push({ topic, text, answer });

  { const x = nz(-9, 9), a = int(3, 9), b = nz(-12, 12); add('Linear equation', `Solve for x:  ${a}x ${sign(b)} = ${num(a * x + b)}`, x); }
  {
    const x = nz(-8, 8), a = int(5, 9), c = int(2, 4); let b = nz(-10, 10); if ((a - c) * x + b === 0) b += b > 0 ? 1 : -1;
    add('Variables on both sides', `Solve for x:  ${a}x ${sign(b)} = ${c}x ${sign((a - c) * x + b)}`, x);
  }
  { const x = nz(-7, 9), a = int(2, 6), b = nz(-6, 6), c = nz(-9, 9); add('Distributing', `Solve for x:  ${a}(x ${sign(b)}) ${sign(c)} = ${num(a * (x + b) + c)}`, x); }
  {
    const x1 = int(-5, 4), y1 = int(-6, 6), run = [2, 4, 5][int(0, 2)], rise = nz(-9, 9);
    add('Slope', `What is the slope of the line through (${num(x1)}, ${num(y1)}) and (${num(x1 + run)}, ${num(y1 + rise)})?`, rise / run);
  }
  { const m = nz(-6, 6), b = nz(-9, 9), x = int(2, 7); add('Slope-intercept form', `A line has slope ${num(m)} and passes through (${x}, ${num(m * x + b)}). In y = mx + b, what is b?`, b); }
  {
    const x = int(-6, 9), y = int(-6, 9), a = int(2, 4);
    add('System of equations', `x + y = ${num(x + y)}  and  ${a}x \u2212 y = ${num(a * x - y)}.  What is x?`, x);
  }
  { const a = int(2, 6); let b = int(3, 9); if (b === a) b += 1; add('Factoring', `x\u00b2 + ${a + b}x + ${a * b} factors as (x + p)(x + q). What is the larger of p and q?`, Math.max(a, b)); }
  {
    const a = int(2, 7), b = -int(1, 6), mid = -(a + b);
    const term = mid === 0 ? '' : ` ${mid < 0 ? '\u2212' : '+'} ${Math.abs(mid) === 1 ? '' : Math.abs(mid)}x`;
    add('Quadratic', `Solve  x\u00b2${term} ${sign(a * b)} = 0.  Give the positive solution.`, a);
  }
  { const a = int(5, 9), b = int(3, 6), c = int(2, 4); add('Exponents', `(x${sup(a)} \u00b7 x${sup(b)}) \u00f7 x${sup(c)} = x to what power?`, a + b - c); }
  {
    const [p, q, h] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][int(0, 3)], k = int(1, 3);
    add('Pythagorean theorem', `A right triangle has legs ${p * k} and ${q * k}. How long is the hypotenuse?`, h * k);
  }
  {
    const k = int(2, 4), x = int(3, 7) * 5;
    add('Geometry', `A triangle\u2019s angles are x\u00b0, ${k}x\u00b0 and ${180 - (k + 1) * x}\u00b0. What is x?`, x);
  }
  {
    const adult = int(8, 12), kid = int(4, 6), a = int(12, 30), k = int(10, 25);
    add('Word problem', `The mine theater sold ${a + k} tickets for $${a * adult + k * kid}. Adults pay $${adult}, kids pay $${kid}. How many adult tickets were sold?`, a);
  }
  return out;
}

/** "x = 4", "4", " −3 ", "1/2", ".5", "$12", "45°": the number a player meant, or null. */
export function parseAnswer(raw) {
  let s = String(raw ?? '').slice(0, 40).trim().toLowerCase()
    .replace(/[\u2212\u2013\u2014]/g, '-').replace(/[$,°\s]/g, '').replace(/degrees?$/, '');
  s = s.replace(/^[a-z]=/, '').replace(/^\+/, '');
  const n = '-?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
  const m = s.match(new RegExp(`^(${n})(?:/(${n}))?$`));
  if (!m) return null;
  const v = m[2] === undefined ? Number(m[1]) : Number(m[1]) / Number(m[2]);
  return Number.isFinite(v) ? v : null;
}
export const isRight = (raw, answer) => { const v = parseAnswer(raw); return v !== null && Math.abs(v - answer) < 1e-6; };
