/** Where the Tourney banner stays out of the way: the Tourney lobby itself, Hold'em tables (and multi-table view), the mines and admin, and the full-screen arcade games. */
export function showTourneyBanner(path) {
  return !/^\/(tourney|t|multi|mines|admin|bichos|colonia|elhalo|foff|party|throwdown)(\/|$)/.test(path);
}
