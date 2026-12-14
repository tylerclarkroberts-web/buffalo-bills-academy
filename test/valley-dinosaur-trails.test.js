import test from 'node:test';
import assert from 'node:assert/strict';
import { blocked, distance, height, inCamp, pond, region, regions, rocks, trees } from '../server/valley/land.js';
import { conditions } from '../server/valley/catalog.js';
import { lavaDistance } from '../server/valley/lava.js';
import { dinosaurTrails } from '../server/valley/dinosaurTrails.js';

test('each dinosaur crossing has four metres of dry clearance at peak eclipse tide', () => {
  const { sea } = conditions(1290);
  assert.equal(sea, 1.04);
  assert.deepEqual(dinosaurTrails.map((trail) => trail.area), regions.map((_, i) => i));
  const obstacles = [...trees, ...rocks];
  for (const { area, points } of dinosaurTrails) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const d = distance(a, b);
      const dx = (b.x - a.x) / d, dz = (b.z - a.z) / d;
      length += d;

      // Check each trunk and boulder against the continuous segment, including the bends.
      for (const o of obstacles) {
        const t = Math.max(0, Math.min(d, dx * (o.x - a.x) + dz * (o.z - a.z)));
        const clearance = Math.hypot(a.x + dx * t - o.x, a.z + dz * t - o.z) - o.r;
        if (clearance < 2) assert.fail(`${regions[area]} crosses an obstacle at ${o.x}, ${o.z}`);
      }

      for (let step = 0; step <= Math.ceil(d * 2); step++) {
        const t = Math.min(d, step / 2);
        for (const offset of [-2, -1, 0, 1, 2]) {
          const x = a.x + t * dx - offset * dz, z = a.z + t * dz + offset * dx;
          const where = `${regions[area]} at ${x}, ${z}`;
          assert.equal(region(x, z), area, where);
          assert.ok(!inCamp({ x, z }) && !blocked(x, z, false, sea), where);
          assert.ok(!pond(x, z, sea) && lavaDistance(x, z) > 2, where);
          const rise = Math.hypot(height(x + 0.5, z) - height(x - 0.5, z), height(x, z + 0.5) - height(x, z - 0.5));
          assert.ok(rise < 0.4, `Steep slope in ${where}`);
        }
      }
    }
    assert.ok(length >= 100 && length <= 210, `${regions[area]} has a ${length} m crossing`);
  }
});
