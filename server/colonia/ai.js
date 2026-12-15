// The CPU colony: takes its whole go at once, through the same apply() a player uses.
// ponytail: greedy, one bug at a time, no plan between them. Each bug heads for the nearest mound it has SEEN and
// does not own (with a preference for rival capitals); with none in sight it walks to the nearest unexplored tile.
// It keeps a bug on any mound of its own with an enemy two tiles off, and sends the nearest spare bug back to one
// left empty. It picks up ruins, chains Reaper kills, builds docks to cross lakes, and lays short trails to its
// capital. Its route-finding knows the land under the fog (only its goals respect the fog).
import { maxHp, statsOf, apply, reachable, targets, strike, canCapture, canExamine, canInfiltrate, canConvert, convertTargets, canHeal, dist, unitAt, unitCost, unitCap, UNITS, TECHS, GATHER, BUILD, TRIBES, EMBASSY_COST, atPeace, hasMet, canBuild, canUse, canGather, canResearch, buildCost, canSeeUnit, visibleUnitAt, picksFor, has, techCost, landlord, moundsOf, wades } from './rules.js';

/** Steps to (gx, gy) from every tile this colony can walk or sail from, ignoring bugs in the way. */
function stepsTo(s, p, gx, gy, canSail = false, flies = false) {
  const climb = TRIBES[s.players[p].tribe]?.perk !== 'skater' && has(s, p, 'climb');
  const skater = flies || TRIBES[s.players[p].tribe]?.perk === 'skater';
  const sail = skater || canSail || has(s, p, 'raft') || s.tiles.some((o, idx) => o.b === 'port' && landlord(s, p, idx % s.size, Math.floor(idx / s.size)));
  const d = new Map([[gy * s.size + gx, 0]]), q = [[gx, gy]];
  while (q.length) {
    const [x, y] = q.shift(), cur = s.tiles[y * s.size + x], n = d.get(y * s.size + x) + 1;
    const fromWater = cur.t === 'water' && cur.b !== 'bridge', fromPort = cur.b === 'port' && landlord(s, p, x, y);
    for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= s.size || yy >= s.size) continue;
      const i = yy * s.size + xx, t = s.tiles[i];
      if (d.has(i) || (t.t === 'rock' && !climb)) continue;
      const wet = t.t === 'water' && t.b !== 'bridge';
      if (wet && !sail) continue;
      if (!skater && fromWater && !wet && !fromPort) continue; // walking onto water requires a friendly dock
      d.set(i, n); q.push([xx, yy]);
    }
  }
  return (x, y) => d.get(y * s.size + x) ?? Infinity;
}

/** Forward steps from (sx, sy) to every reachable tile, allowing boarding via friendly docks. */
function stepsFrom(s, p, sx, sy, afloat = false, flies = false) {
  const climb = TRIBES[s.players[p].tribe]?.perk !== 'skater' && has(s, p, 'climb');
  const skater = flies || TRIBES[s.players[p].tribe]?.perk === 'skater';
  const d = new Map([[sy * s.size + sx, 0]]), q = [[sx, sy, afloat || skater]];
  while (q.length) {
    const [x, y, onWater] = q.shift(), n = d.get(y * s.size + x) + 1;
    for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= s.size || yy >= s.size) continue;
      const i = yy * s.size + xx, t = s.tiles[i];
      if (d.has(i) || (t.t === 'rock' && !climb)) continue;
      const wet = t.t === 'water' && t.b !== 'bridge';
      if (!skater && wet && !onWater && !(t.b === 'port' && landlord(s, p, xx, yy))) continue;
      d.set(i, n); q.push([xx, yy, wet || skater]);
    }
  }
  return (x, y) => d.get(y * s.size + x) ?? Infinity;
}

export function playTurn(s, p) {
  const out = [];
  const act = (a) => { try { out.push(...apply(s, p, a)); return true; } catch { return false; } };
  const P = s.players[p];
  // Respond to incoming peace treaties first
  const aliveOthers = s.players.map((pl, qi) => (qi !== p && pl.alive ? qi : -1)).filter((qi) => qi >= 0);
  for (const off of (s.offers || []).filter((o) => o.to === p)) {
    const siegeThem = moundsOf(s, off.from).some((m) => dist(m.x, m.y, s.units.find((u) => u.owner === p)?.x ?? -9, s.units.find((u) => u.owner === p)?.y ?? -9) <= 1);
    const accept = (s.win !== 'might' || aliveOthers.length > 1) && !siegeThem;
    act({ k: 'peace_respond', from: off.from, accept });
  }
  // In a Might endgame where every remaining rival is at peace, break peace to close out conquest
  if (aliveOthers.length > 0 && aliveOthers.every((qi) => atPeace(s, p, qi)) && (s.win === 'might' || s.turn >= s.maxTurns - 4)) {
    act({ k: 'peace_break', with: aliveOthers[0] });
  }

  // a small steady nudge per tile and colony, so equal choices do not all break toward the top-left corner
  const nudge = (x, y) => ((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(p + 1, 83492791) ^ s.seed) >>> 0) % 997 / 1000;
  const hit = (u) => {
    const best = targets(s, u).map((d) => ({ d, ...strike(s, u, d) })).sort((a, b) => (b.dmg >= b.d.hp) - (a.dmg >= a.d.hp) || b.dmg - a.dmg)[0];
    return !!best && best.dmg > 0 && (best.back < u.hp || (s.turn >= 25 && best.dmg >= best.d.hp)) && act({ k: 'attack', id: u.id, x: best.d.x, y: best.d.y });
  };
  const swing = (u) => { let did = false; for (let k = 0; k < 12 && s.units.includes(u) && hit(u); k++) did = true; return did; };
  for (const u of s.units.filter((v) => v.owner === p)) {
    if (s.over) return out;
    if (!s.units.includes(u)) continue;
    if (canExamine(s, u) && act({ k: 'examine', id: u.id })) continue;
    if (canCapture(s, u) && act({ k: 'capture', id: u.id })) continue;
    if (u.type === 'cloak') {
      const targetMound = s.mounds.find((m) => m && m.owner >= 0 && m.owner !== p && canInfiltrate(s, u, m.x, m.y));
      if (targetMound && act({ k: 'infiltrate', id: u.id, x: targetMound.x, y: targetMound.y })) continue;
    }
    if (u.type === 'mystic') {
      const conv = convertTargets(s, u)[0];
      if (conv && act({ k: 'convert', id: u.id, x: conv.x, y: conv.y })) continue;
    }
    const curTile = s.tiles[u.y * s.size + u.x];
    if (curTile?.res === 'amber' && (TRIBES[P.tribe]?.perk === 'skater' || has(s, p, 'raft')) && act({ k: 'collect', id: u.id })) continue;
    if (swing(u) && !u.esc) continue;
    const seen = P.seen, near = (a, b) => dist(u.x, u.y, a.x, a.y) + nudge(a.x, a.y) - dist(u.x, u.y, b.x, b.y) - nudge(b.x, b.y);
    const foes = s.units.filter((v) => v.owner !== p && !atPeace(s, p, v.owner) && canSeeUnit(s, p, v));
    const shaky = moundsOf(s, p).filter((m) => foes.some((v) => dist(v.x, v.y, m.x, m.y) <= 2)); // my mounds with company
    if (shaky.some((m) => m.x === u.x && m.y === u.y)) { if (canHeal(s, u)) act({ k: 'heal', id: u.id }); continue; } // somebody has to stay home
    const taken = (m) => s.units.some((v) => v !== u && v.owner === p && v.x === m.x && v.y === m.y);
    const reach = reachable(s, u), ruin = reach.find((t) => s.tiles[t.y * s.size + t.x].ruin);
    const fights = !!UNITS[u.type].atk;
    let goal = fights && shaky.filter((m) => !unitAt(s, m.x, m.y) && dist(u.x, u.y, m.x, m.y) <= 4).sort(near)[0];
    if (!goal && ruin) { act({ k: 'move', id: u.id, x: ruin.x, y: ruin.y }); if (s.units.includes(u)) swing(u); continue; }
    if (fights && !goal && u.hp <= maxHp(u) * 0.5 && canHeal(s, u)) { act({ k: 'heal', id: u.id }); continue; }
    const capBonus = s.win === 'might' || s.turn >= 25 ? 4 : 1.5;
    if (u.type === 'cloak') goal = s.mounds.filter((m) => m && m.owner >= 0 && m.owner !== p && !atPeace(s, p, m.owner) && seen[m.y * s.size + m.x]).sort(near)[0];
    else if (u.type === 'mystic') goal = foes.sort(near)[0] || s.units.filter((v) => v.owner === p && UNITS[v.type].atk).sort((a, b) => (b.hp < maxHp(b)) - (a.hp < maxHp(a)) || near(a, b))[0];
    else if (u.type === 'nurse') goal = s.units.filter((v) => v.owner === p && UNITS[v.type].atk).sort((a, b) => (b.hp < maxHp(b)) - (a.hp < maxHp(a)) || near(a, b))[0]; // to whoever is hurt
    else if (fights) goal ||= s.mounds.filter((m) => m.owner !== p && (m.owner < 0 || (!atPeace(s, p, m.owner) && !P.brokePeace?.[m.owner])) && seen[m.y * s.size + m.x] && !taken(m))
      .sort((a, b) => (dist(u.x, u.y, a.x, a.y) - (a.cap >= 0 ? capBonus : 0) + nudge(a.x, a.y)) - (dist(u.x, u.y, b.x, b.y) - (b.cap >= 0 ? capBonus : 0) + nudge(b.x, b.y)))[0]; // a Scout only explores
    if (!goal) { // nothing in sight: the nearest fog it can walk or sail to
      const from = stepsFrom(s, p, u.x, u.y, !!u.raft, wades(s, u)); let best = Infinity;
      seen.forEach((v, i) => { const x = i % s.size, y = Math.floor(i / s.size), d = v ? Infinity : from(x, y) + nudge(x, y); if (d < best) { best = d; goal = { x, y }; } });
    }
    if (!goal) continue;
    const far = stepsTo(s, p, goal.x, goal.y, !!u.raft, wades(s, u)), step = reach.sort((a, b) => far(a.x, a.y) + nudge(a.x, a.y) - far(b.x, b.y) - nudge(b.x, b.y))[0];
    if (step && far(step.x, step.y) < far(u.x, u.y)) act({ k: 'move', id: u.id, x: step.x, y: step.y });
    if (s.units.includes(u)) swing(u);
  }
  if (s.over) return out;
  // growth rewards: the giant when it is on offer, otherwise whatever pays (the first of each pair)
  const choose = () => { for (const m of moundsOf(s, p)) while (m.picks?.length) { const o = picksFor(m.picks[0]); if (!act({ k: 'pick', mound: s.mounds.indexOf(m), choice: o.includes('giant') ? 'giant' : o[0] }) && !act({ k: 'pick', mound: s.mounds.indexOf(m), choice: o[0] })) break; } };
  choose();
  const reserve = Math.min(2, unitCost(s, p, 'grunt'));
  s.tiles.forEach((t, i) => {
    const x = i % s.size, y = Math.floor(i / s.size);
    if (!landlord(s, p, x, y) || t.ruin) return;
    if (t.res === 'amber' && (TRIBES[P.tribe]?.perk === 'skater' || has(s, p, 'raft'))) act({ k: 'gather', x, y });
    if (canGather(s, p) && GATHER[t.res] && has(s, p, GATHER[t.res].tech)) act({ k: 'gather', x, y });
    for (const what of Object.keys(BUILD).reverse()) {
      if (what === 'bridge' || !canUse(s, p, what)) continue;
      const cost = buildCost(s, p, what);
      if (what === 'port' && (P.sugar < cost + 4 || s.tiles.some((o) => o.own === t.own && o.b === 'port'))) continue;
      if (what === 'snare' && s.tiles.some((o) => o.own === t.own && o.b === 'snare')) continue;
      if (BUILD[what].reveal) {
        if (s.tiles.some((o) => o.own === t.own && o.b === what)) continue;
        let anyFog = false;
        const r = BUILD[what].reveal;
        for (let yy = Math.max(0, y - r); yy <= Math.min(s.size - 1, y + r) && !anyFog; yy++) {
          for (let xx = Math.max(0, x - r); xx <= Math.min(s.size - 1, x + r); xx++) {
            if (!P.seen[yy * s.size + xx]) { anyFog = true; break; }
          }
        }
        if (!anyFog) continue;
      }
      if (BUILD[what].temple && (s.win === 'might' || P.sugar < cost + 6 || s.tiles.some((o) => o.own === t.own && BUILD[o.b]?.temple))) continue;
      if (BUILD[what].cap && !BUILD[what].one && s.units.filter((v) => v.owner === p).length + 1 < unitCap(s, p)) continue;
      const spendReserve = BUILD[what].monument ? 0 : reserve;
      if (P.sugar >= cost + spendReserve && canBuild(s, x, y, what) === true) act({ k: 'build', what, x, y }); // boosters first, or gardens take every field; keeps reserve back for a grunt
    }
  });
  const cap = moundsOf(s, p).find((m) => m.cap === p);
  if (cap && has(s, p, 'trail') && P.sugar >= 6) {
    const linkable = moundsOf(s, p).find((m) => m !== cap && !m.linked && dist(m.x, m.y, cap.x, cap.y) <= 4);
    if (linkable) {
      let cx = linkable.x, cy = linkable.y;
      for (let step = 0; step < 3 && (cx !== cap.x || cy !== cap.y); step++) {
        cx += Math.sign(cap.x - cx); cy += Math.sign(cap.y - cy);
        if (cx === cap.x && cy === cap.y) break;
        const rt = s.tiles[cy * s.size + cx];
        if (rt && !rt.ruin && !rt.road && rt.m === undefined) {
          if (rt.t === 'field' || rt.t === 'forest') act({ k: 'road', x: cx, y: cy });
          else if (rt.t === 'water' && !rt.deep && canBuild(s, cx, cy, 'bridge') === true) act({ k: 'build', what: 'bridge', x: cx, y: cy });
        }
      }
    }
  }
  if (has(s, p, 'diplomacy') && P.sugar >= EMBASSY_COST + 4) {
    for (const q of aliveOthers) {
      if (hasMet(s, p, q)) act({ k: 'embassy', target: q });
    }
  }
  choose();
  for (const m of moundsOf(s, p)) {
    const seen = P.seen, mine = s.units.filter((v) => v.owner === p), n = (t) => mine.filter((v) => v.type === t).length;
    const foes = s.units.filter((v) => v.owner !== p && !atPeace(s, p, v.owner) && canSeeUnit(s, p, v));
    const fast = foes.some((v) => statsOf(s, v).move >= 3), held = s.mounds.some((o) => o.owner >= 0 && o.owner !== p && !atPeace(s, p, o.owner) && seen[o.y * s.size + o.x] && visibleUnitAt(s, p, o.x, o.y));
    const pressed = foes.some((v) => dist(v.x, v.y, m.x, m.y) <= 2), army = mine.filter((v) => UNITS[v.type].atk).length;
    const worth = { grunt: 1, shield: pressed ? 2.5 : 1, spitter: 2, stinger: fast ? 3 : 1.2, hopper: 2.5, borer: held ? 3 : 1.2, bomber: 3,
      reaper: army >= 2 ? 3.2 : 1.5, nurse: army >= 4 && !n('nurse') ? 2.5 : 0, mystic: has(s, p, 'philosophy') && !n('mystic') && foes.length ? 2.2 : 0,
      scout: s.turn <= 10 && !n('scout') && seen.filter(Boolean).length < seen.length * 0.6 ? 2 : 0,
      cloak: has(s, p, 'diplomacy') && !n('cloak') && army >= 2 ? 1.5 : 0 };
    const type = Object.keys(worth).filter((k) => worth[k] && has(s, p, UNITS[k].tech) && unitCost(s, p, k) <= P.sugar).sort((a, b) => worth[b] / (1 + n(b)) - worth[a] / (1 + n(a)))[0];
    if (type) act({ k: 'train', mound: s.mounds.indexOf(m), type });
  }
  const tech = Object.keys(TECHS).filter((k) => !P.techs.includes(k) && has(s, p, TECHS[k].needs) && canResearch(s, p, k)).sort((a, b) => techCost(s, p, a) - techCost(s, p, b))[0];
  if (tech) act({ k: 'research', tech });
  act({ k: 'end' });
  return out;
}
