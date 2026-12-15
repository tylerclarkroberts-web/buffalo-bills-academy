import { distance } from '../../../server/valley/land.js';
import { species } from '../../../server/valley/catalog.js';

// Keep the interaction point at the centre of each pen while the resident
// circles inside it. A new collector's first exhibit lives beside the tent.
export function exhibitPositions(site) {
  const pens = site.layout.filter((o) => o.kind === 'pen');
  return (site.exhibits || []).map((bug, i) => {
    const pen = pens[i] || { x: site.x + 3.6, z: site.z + 1.2 };
    return { id: 'display:' + site.id + ':' + i, bug, x: pen.x, z: pen.z, radius: pens[i] ? 0.64 : 0.88 };
  });
}

export function nearbyExhibits(s, me) {
  const found = [];
  if (!s.safe || me.duel) return found;
  for (const site of s.plots) {
    if (!site.exhibits?.length || distance(me, site) > 33) continue;
    for (const { id, bug, x, z } of exhibitPositions(site)) {
      if (distance(me, { x, z }) > 12) continue;
      found.push({
        kind: 'service',
        place: 'exhibit',
        id,
        x,
        z,
        site,
        name: species[bug.species].name + ' · ' + site.name,
        display: site.id === s.me ? { ...bug, specimen: s.home.records?.[bug.species] ?? bug.specimen } : bug,
      });
    }
  }
  return found;
}
