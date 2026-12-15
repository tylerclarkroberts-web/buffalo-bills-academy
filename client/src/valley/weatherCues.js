import { randomStream } from '../../../server/valley/land.js';

const names = { clear: 'Clear', drizzle: 'Light rain', rain: 'Rain', storm: 'Thunderstorm', mist: 'Mist', ash: 'Ashfall', rift: 'Time fracture' };

export function weatherName(kind, area) {
  if (kind === 'mist' && area === 0) return 'Marsh fog';
  if (area === 2 || area === 6) {
    if (kind === 'mist') return 'Sea fog';
    if (kind === 'storm') return 'Coastal squall';
  }
  if (kind === 'rain' && area === 4) return 'Monsoon';
  return names[kind] || kind;
}

export const weatherWait = (seconds) => seconds < 60 ? seconds + 's' : Math.ceil(seconds / 60) + ' min';

// Keep the main bolt and the two smaller forks on the same bearings for
// everyone in the valley. The thunder follows the brightest of the three.
export function stormCell(seed) {
  const rand = randomStream(Math.imul(seed, 0x9e3779b1));
  const start = rand() * Math.PI * 2;
  return { rand, bearing: (k) => start + (k * Math.PI * 2) / 3 + rand() * 0.47 };
}

export function thunderPan(s, listener) {
  const bearing =
    s.weather === 'ash' ? Math.atan2(1284 - listener.x, listener.z + 1255) : stormCell(s.thunder).bearing(0);
  return 0.84 * Math.sin(bearing - (listener.yaw || 0));
}

// In the fracture the lift groans across the valley once a minute. Use
// valley seconds for the shared swell, never the tab's animation clock.
const toll = 6;
export function fracturePulse(seconds) {
  const age = (seconds % 60) - toll;
  const x = Math.min(1, Math.max(0, Math.min(age / 2.4, (14 - age) / 11.6)));
  return x * x * (3 - 2 * x);
}

export function hearsFracture(s, last) {
  if (s.weather !== 'rift' || !last || s.time <= last.time || s.time - last.time > 0.45) return false;
  return Math.floor((s.time - toll) / 60) > Math.floor((last.time - toll) / 60);
}
