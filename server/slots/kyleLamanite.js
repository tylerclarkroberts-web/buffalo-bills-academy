// "Kyle the Lamanite" slot machine (play money only).
// Reuses the Slots server engine (./index.js), Progressive jackpots, and Tootin' Weenies math (./math.js)
// via a 1-to-1 symbol mapping (./kyleLamaniteMath.js).
import { Slots } from './index.js';
import { KYLE_PAYS, spin as runKyleSpin } from './kyleLamaniteMath.js';

export class KyleLamaniteSlots extends Slots {
  constructor(opts) {
    super({
      ...opts,
      docKey: 'slots_kyle_lamanite',
      machineId: 'kyle-the-lamanite',
      title: 'Kyle the Lamanite',
      txnLabel: 'Kyle the Lamanite',
      runSpinFn: runKyleSpin,
      paytable: KYLE_PAYS,
    });
  }
}
