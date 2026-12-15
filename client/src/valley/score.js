// "Second notice". The open C on the cellos bends down into the noise
// of the lift. The low notes and the answer run on different cycles so
// the valley can stay quiet between calls without restarting a song.
const bass = [0, -5, -4, null, -7, -6, -5, null, -12, -5, -1, 0, null, null, -7, -8];
const answer = [7, null, 1, 3, null, -1, null, null, 5, 6, null];
const pitch = (n) => 2 ** (n / 12);

// Start silent even when the lift schedules a song a second ahead.
export function musicEnvelope(gain, at, span, volume, fadeIn, fadeOut) {
  const attack = Math.min(fadeIn, span * 0.35);
  gain.value = 0;
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(volume, at + attack);
  gain.setValueAtTime(volume, at + Math.max(attack, span - fadeOut));
  gain.linearRampToValueAtTime(0, at + span);
}

export function underscore(zone, at, tick, play, tone, noise) {
  const measure = Math.floor(tick / 8),
    beat = tick % 8;
  const night = zone === 'dusk',
    danger = zone === 'hunt' || zone === 'rival';
  const base = bass[measure % bass.length];
  const floor = base ?? -5;
  if (danger) {
    // Irregular spiccato strokes leave gaps around the warning and impact.
    const off = measure % 2 ? 5 : 6;
    if (beat === 0 || beat === 3 || beat === off) {
      const offset = beat === off ? 1 : 0;
      const side = zone === 'rival' ? (beat === 3 ? -0.56 : 0.56) : -0.14;
      if (!play('pulse', at, 0.21, side, pitch(floor + offset))) noise(at, 170, 56, 0.49, 0.18, side);
      tone(at, 92, 36, 0.4, 0.083);
      if (!beat) play('dust', at, 0.09, 0.23, 1.49);
    }
    return;
  }
  if (!beat && base != null) {
    const rate = pitch(base);
    const level = zone === 'camp' ? 0.125 : 0.166;
    if (!play('cello', at, level, -0.28, rate)) {
      noise(at, 220, 67, 2.9, 0.08, -0.31, 0.8);
      tone(at, 130.81 * rate, 129.8 * rate, 4.8, 0.047, 'triangle', -0.12, 1.05);
    }
    if (night || measure % 3 === 0) play('bow', at + 0.22, 0.092, 0.36, rate * 0.982);
    if (measure % 4 === 0) play('dust', at, 0.13, 0.08, 0.91);
  }
  if (beat === 5 && base != null) {
    const reply = answer[measure % answer.length];
    if (reply != null) play('cello', at, night ? 0.094 : 0.081, 0.43, pitch(reply) * 1.007);
  }
  if (beat === 2 && (zone === 'rail' || (measure + 2) % 5 === 0)) {
    play('steel', at, zone === 'rail' ? 0.17 : 0.065, measure % 2 ? -0.5 : 0.5, pitch(floor));
  }
  if (zone === 'rail' && !(beat % 2)) noise(at, beat % 4 ? 1260 : 1850, 720, 0.12, 0.035, beat % 4 ? -0.28 : 0.28);
}
