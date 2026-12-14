import { Shop } from '../../server/shop.js';

// Exercise the real inventory rules without a disk store in simulation tests.
export function fieldJars(world, player, count, kind = 'jar') {
  world.shop ??= new Shop({ store: { loadDoc: (_, fallback) => fallback, saveDoc() {} } });
  world.shop.grantItem(player.id, kind, count);
  return world.shop;
}
