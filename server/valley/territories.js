// The same circuit drives each migrating group and its worn tracks.
// A lane offsets each animal from the centre of the trail.
export const clearings = {
  arthropleura: [-96, 80],
  mesophyletis: [544, 592],
  euphoberia: [-582, 581],
  marrella: [-539, -525],
  rhyniella: [535, -537],
};

export const circuit = [
  [-8, -3],
  [7, -4],
  [8, 4],
  [-6, 4],
];

export function herdSite(w) {
  const site = clearings[w.species];
  const lane = Number(w.id.split('-')[1]) - 4;
  if (!site || Math.abs(lane) > 1) return;
  return [site[0] - lane * 2.6, site[1] + lane * 3.7];
}
