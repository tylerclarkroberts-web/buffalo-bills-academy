import { MathUtils } from 'three';

const { smoothstep, lerp } = MathUtils;

// A footfall, not an input prompt. Reduced motion shows the same rescue
// as five distinct poses, with no continuous camera movement or shake.
const shots = [
  { beat: 'step',   at: 0,    stillAt: 0,    pose: 1.05 },
  { beat: 'catch',  at: 1.1,  stillAt: .85,  pose: 1.84 },
  { beat: 'pull',   at: 1.95, stillAt: 1.7,  pose: 2.32 },
  { beat: 'impact', at: 2.6,  stillAt: 2.55, pose: 2.83 },
  { beat: 'safe',   at: 4.1,  stillAt: 3.4,  pose: 4.78 },
];

export const trapDuration = still => still ? 4.5 : 5.6;

export function trapFrame(elapsed, still) {
  const shot = shots.findLast(s => elapsed >= (still ? s.stillAt : s.at));
  return { beat: shot.beat, pose: still ? shot.pose : elapsed };
}

// The bug flies across the plate under its own power. Once the claw closes,
// drive it from the posed cuff, leading the recoil before the miner falls.
export function rescuePose(t, grip, height) {
  const leap = smoothstep(t,1.11,1.65);
  const arc = Math.sin(Math.PI*leap);
  const brace = smoothstep(t,1.66,1.94);
  const settle = smoothstep(t,2.44,3.12);
  const pull = brace*(1-settle);
  const alert = smoothstep(t,.9,1.16);
  const shake = Math.sin(41*t)*pull;
  const flinch = Math.max(0,1-Math.abs(t-2.67)*6);
  const tap = at => Math.max(0,1-Math.abs(t-at)*9);
  const knock = tap(4.51)+tap(4.82);
  return {
    x: lerp(.62,grip.x+.12-.22*settle,leap)+.4*arc,
    y: lerp(.76+.06*Math.sin(8*t)+.2*alert,
      Math.max(height+.095,grip.y+.12-.16*settle+.19*pull+.023*shake)+.03*settle*Math.sin(6*t),leap)+.64*arc,
    z: lerp(.62-.98*smoothstep(t,0,1),grip.z+.26+.30*brace-.12*settle,leap),
    yaw: 2.55-2.1*alert+1.97*smoothstep(t,1.36,1.72)+.7*settle,
    pitch: -.34*arc+.2*pull+.09*knock,
    roll: -.4*arc+.17*pull+.08*shake-.15*flinch,
    gazeUp: .62*(alert-leap)+.27*settle-.25*pull,
    reach: smoothstep(t,1.44,1.65), anchor: grip, knock,
    flinch, hang: 0, slip: 0, plead: .22+.5*settle,
    scramble: .25+.75*(alert-settle),
  };
}
