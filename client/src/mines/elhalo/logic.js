// EL HALO rules live with the server match so both sides agree (server/elhalo/rules.js). Re-exported here so the
// client code keeps importing './logic.js'. Nothing in the rules touches money.
export * from '../../../../server/elhalo/rules.js';
// how the guns kick, bloom and sit in your hands: the client's own business, so it lives on this side
export * from './gunfeel.js';
