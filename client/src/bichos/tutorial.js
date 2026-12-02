// The guided first match: a list of coach marks, each one waiting for the player to do the thing it asks. The steps are
// not a script the game plays: they read what really happened in the go (the bug moved, a jump event, the aim changed, the
// big button charged, a shot fired) and move on when it did. Do things out of order and the marks catch up.
// Go 1 teaches the five basics (walk, jump, aim, wind, power, fire, retreat); go 2 the turn clock, the weapon menu and a
// fused grenade; from go 3 it just says what's left to do.

/** key: the flag that completes it (set from what the player did); hl: the control to ring; go: which go of yours it belongs to. */
export const STEPS = [
  { id: 'walk', go: 1, flag: 'walked', hl: 'right', title: 'Walk', text: 'Hold ▶ to walk toward the enemy bug.' },
  { id: 'jump', go: 1, flag: 'jumped', hl: 'jump', title: 'Jump', text: 'Tap Salto to hop. Mortal flips you backward.' },
  { id: 'aim', go: 1, flag: 'aimed', hl: 'aim', title: 'Aim', text: 'Lob it up and over: drag to a point above the enemy, or nudge with ▲ ▼.' },
  { id: 'wind', go: 1, flag: 'wind', hl: 'wind', title: 'Wind', text: 'It pushes the Bugzooka sideways. Aim a little into it.', ok: 'Got it' },
  { id: 'power', go: 1, flag: 'charged', hl: 'fire', title: 'Power', text: 'Press and hold FUEGO for about half a second. Longer flies farther.' },
  { id: 'fire', go: 1, flag: 'fired', hl: 'fire', title: 'Fire', text: 'Now let go.' },
  { id: 'retreat', go: 1, flag: 'retreated', hl: 'left', title: 'Retreat', text: 'After you fire you get 5 seconds to run for cover. Hold ◀.' },
  { id: 'turns', go: 2, flag: 'turns', hl: 'timer', title: 'Turns', text: 'You go, then the CPU. Each go is 45 seconds. With friends it is 24 hours a go, and the game pings you when it is yours.', ok: 'Got it' },
  { id: 'menu', go: 2, flag: 'menu', hl: 'weapon', title: 'Weapons', text: 'Tap the weapon button to open the armoury.' },
  { id: 'pick', go: 2, flag: 'picked', hl: 'wpn-granada', title: 'Granada', text: 'Pick the Granada. It bounces, then bursts.' },
  { id: 'fuse', go: 2, flag: 'fused', hl: 'fuse', title: 'Fuse', text: 'Choose a fuse: how many seconds before it goes off.' },
  { id: 'throw', go: 2, flag: 'fired', hl: 'fire', title: 'Throw', text: 'Aim, hold FUEGO, let go.' },
];
export const GO_STEPS = (go) => STEPS.filter((s) => s.go === go);
export const TOTAL = STEPS.length;

/** The step to show now, or null (nothing left this go). A fired shot completes everything before it; flags are never undone. */
export function currentStep(go, flags) {
  const list = GO_STEPS(Math.min(go, 2));
  if (go > 2) return null;
  const f = { ...flags };
  if (go === 1 && f.fired) Object.assign(f, { walked: true, jumped: true, aimed: true, wind: true, charged: true });
  if (go === 2 && f.fired) Object.assign(f, { turns: true, menu: true, picked: true, fused: true });
  return list.find((s) => !f[s.flag]) || null;
}
export const stepNo = (step) => STEPS.findIndex((s) => s.id === step.id) + 1;

const key = (code) => `bichos.tut.${code}`;
export function loadFlags(code, go) {
  try { const o = JSON.parse(localStorage.getItem(key(code)) || 'null'); if (o && o.go === go) return o.flags || {}; } catch { /* private mode */ }
  return {};
}
export function saveFlags(code, go, flags) { try { localStorage.setItem(key(code), JSON.stringify({ go, flags })); } catch { /* private mode */ } }
