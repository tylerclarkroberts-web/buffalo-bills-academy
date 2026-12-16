// Public launch also settles retired gear and old shifts. Opening the
// pyramid without a password must not trigger that migration by itself.
export class Gate {
  constructor(env) {
    this.public = env.SHAFT_13_OPEN === 'public';
    this.enabled = this.public || [undefined, 'playtest', '1'].includes(env.SHAFT_13_OPEN);
  }
}
