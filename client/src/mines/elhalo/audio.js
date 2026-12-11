// EL HALO sound. The background music is Tyler's own track (client/public/elhalo/musica.mp3, re-encoded to 96 kbps),
// looped through WebAudio so its volume works on phones too and it only starts after a tap. The guns are real
// recordings (short mono clips in client/public/elhalo/sfx/, CC0: see client/public/credits/El-Halo-Sounds-LICENSE.txt)
// over a synthesised thump, thrown back by the canyon. Everything else is synthesised here: piñatas, the shield, the
// truck horn and the night things.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const MUSIC_URL = '/elhalo/musica.mp3';
export const MUSIC_LEVELS = [['ALTA', 0.5], ['BAJA', 0.18], ['OFF', 0]];
export const SFX_URL = '/elhalo/sfx/';
// what each gun's round sounds like on tape: [clip, volume, pitch, cut after (s), how much the canyon throws back]
export const SHOTS = {
  pistol: ['pistola', 0.95, 1, 0.55, 0.32],
  rifle: ['rifle', 0.72, 1, 0.3, 0.16],
  rafaga: ['rafaga', 0.75, 1.04, 0.34, 0.2],
  torreta: ['torreta', 0.85, 0.9, 0.3, 0.16],
  escopeta: ['escopeta', 1, 1, 0.9, 0.42],
  escopetita: ['escopetita', 0.95, 1.06, 0.7, 0.36],
  francotirador: ['franco', 1, 1, 1.3, 0.55],
  cohetes: ['cohete', 0.9, 0.72, 0.9, 0.4],
  laser: ['laser', 0.75, 0.8, 0.8, 0.4],
  chispas: ['chispas', 0.55, 1, 0.3, 0.18],
  agujas: ['agujas', 0.4, 1.25, 0.2, 0.1],
};
export const CLIPS = [...new Set(Object.values(SHOTS).map((c) => c[0]))];

export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  const music = ctx.createGain(); music.gain.value = 0.22; music.connect(master);
  const sfx = ctx.createGain(); sfx.gain.value = 0.55; sfx.connect(master);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const nz = (dest, t, dur, { type = 'bandpass', f = 1200, q = 1, v = 0.5, f2 } = {}) => {
    const s = ctx.createBufferSource(); s.buffer = noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl).connect(g).connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  };
  const tone = (dest, t, dur, f, { type = 'sine', v = 0.3, f2, a = 0.004 } = {}) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
  };
  // a shot heard from across the canyon: quieter, and with the top end gone
  const bus = (vol, far) => {
    if (vol >= 0.99 && far <= 0) return sfx;
    const g = ctx.createGain(); g.gain.value = vol;
    if (far > 0) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000 - 5200 * Math.min(1, far); g.connect(lp).connect(sfx); } else g.connect(sfx);
    return g;
  };
  // The recordings arrive a moment after the canyon opens. Until one has (or if it never does) that gun plays its
  // synthesised round on its own, so nothing waits on the download.
  const clips = {};
  const onset = (buf) => { // an mp3 starts with a few ms of encoder silence: skip it, or every shot lands late
    const d = buf.getChannelData(0); let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.06) return Math.max(0, i - 16) / buf.sampleRate;
    return 0;
  };
  const loadClips = () => {
    if (typeof fetch !== 'function') return;
    for (const name of CLIPS) {
      // (a missing file comes back as the app's own page, hence the type check; old Safari only takes callbacks, and
      // newer browsers also return a promise that must not be left to reject on its own)
      fetch(`${SFX_URL}${name}.mp3`).then((r) => (r.ok && !/html/.test(r.headers.get('content-type') || '') ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((b) => new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); if (p && p.catch) p.catch(no); }))
        .then((buf) => { clips[name] = { buf, at: onset(buf) }; }).catch(() => { /* the synth gun carries on */ });
    }
  };
  const clipTimer = setTimeout(loadClips, 1500); // after the canyon itself has loaded
  // play a recording at t into dest; false if it has not arrived
  const clip = (dest, name, t, v = 1, rate = 1, cut = 0) => {
    const c = clips[name]; if (!c) return false;
    const s = ctx.createBufferSource(); s.buffer = c.buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = v;
    const len = (c.buf.duration - c.at) / rate;
    if (cut && cut < len) { g.gain.setValueAtTime(v, t + cut * 0.55); g.gain.linearRampToValueAtTime(0.0001, t + cut); s.connect(g).connect(dest); s.start(t, c.at); s.stop(t + cut + 0.02); }
    else { s.connect(g).connect(dest); s.start(t, c.at); }
    return true;
  };
  // The canyon: one wall throws a round back after about a fifth of a second, the far one after twice that, and the
  // rest rolls away down the gorge. Built the first time somebody fires.
  let canyon = null;
  const canyonIn = () => {
    if (canyon) return canyon;
    const sr = ctx.sampleRate, n = Math.floor(sr * 1.5), ir = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const s = i / sr; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.4 * Math.min(1, s / 1.2)); d[i] = lp * Math.exp(-s * 3.6) * Math.min(1, s / 0.03) * 0.35; }
      for (const [at, k] of [[0.19, 1.6], [0.42, 0.8], [0.66, 0.35]]) {
        const i0 = Math.floor((at + ch * 0.011) * sr);
        for (let j = 0; j < 600 && i0 + j < n; j++) d[i0 + j] += (Math.random() * 2 - 1) * k * Math.exp(-j / 140);
      }
    }
    const cv = ctx.createConvolver(); cv.buffer = ir;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800;
    const g = ctx.createGain(); g.gain.value = 1.7;
    cv.connect(lp).connect(g).connect(sfx);
    canyon = cv; return cv;
  };
  // Stereo panning helper for directional incoming hits.
  const panBus = (pan = 0) => {
    const p = Math.max(-0.9, Math.min(0.9, Number(pan) || 0));
    if (!p || !ctx.createStereoPanner) return sfx;
    const sp = ctx.createStereoPanner();
    sp.pan.value = p;
    sp.connect(sfx);
    return sp;
  };
  const horn = (t, n, dur, v) => {
    const f = midi(n), out = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.05); lp.frequency.linearRampToValueAtTime(1700, t + dur);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(v, t + 0.03); out.gain.setValueAtTime(v * 0.85, t + dur - 0.04); out.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.06);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.009, t + Math.min(0.25, dur));
    vib.connect(vg);
    for (const [type, det] of [['sawtooth', -6], ['sawtooth', 5], ['square', 0]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; vg.connect(o.frequency);
      const g = ctx.createGain(); g.gain.value = type === 'square' ? 0.25 : 0.5; o.connect(g).connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
    vib.start(t); vib.stop(t + dur + 0.1); lp.connect(out).connect(music);
  };

  // The tension layer: a low pulse under the music that swells when the fight is hot. It is generated here,
  // like everything else, and it rides the music bus so the volume slider and MUTE take it with them.
  let tension = 0, tensionNodes = null;
  function ensureTension() {
    if (tensionNodes) return tensionNodes;
    const g = ctx.createGain(); g.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 7;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 36;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 1.6;   // the heartbeat
    const lfoG = ctx.createGain(); lfoG.gain.value = 240;
    lfo.connect(lfoG).connect(lp.frequency);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(music);
    o.start(); o2.start(); lfo.start();
    tensionNodes = { g, o, lfo };
    return tensionNodes;
  }

  let muted = false, playing = false, level = 0, el = null;
  function ensureEl() {
    if (el || typeof Audio === 'undefined') return el;
    el = new Audio(MUSIC_URL); el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
    try { ctx.createMediaElementSource(el).connect(music); } catch { el.volume = 0.5; }
    return el;
  }
  function applyMusic() {
    music.gain.value = MUSIC_LEVELS[level][1];
    const want = playing && !muted && MUSIC_LEVELS[level][1] > 0;
    if (want) { ensureEl(); el.play().catch(() => {}); } else if (el) el.pause();
  }
  const api = {
    ctx,
    resume() { if (ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {}); },
    setMuted(m) { muted = m; if (m) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); applyMusic(); },
    music(on) { if (on === playing) return; playing = on; applyMusic(); },  // call from a tap: browsers block autoplay
    setMusicLevel(i) { level = ((i % MUSIC_LEVELS.length) + MUSIC_LEVELS.length) % MUSIC_LEVELS.length; applyMusic(); return level; },
    get musicLevel() { return level; },
    get musicPlaying() { return !!el && !el.paused; },
    // 0 = quiet street, 1 = the whole canyon is on top of you. The caller smooths it; this just follows.
    setTension(x) {
      const v = Math.max(0, Math.min(1, Number(x) || 0));
      tension = v;
      if (!v) { if (tensionNodes) tensionNodes.g.gain.value = 0; return 0; }
      const n = ensureTension(), t = ctx.currentTime;
      n.g.gain.setTargetAtTime(0.3 * v, t, 0.4);
      n.lfo.frequency.setTargetAtTime(1.5 + 2.8 * v, t, 0.7);
      n.o.frequency.setTargetAtTime(44 + 20 * v, t, 0.9);
      return v;
    },
    get tension() { return tension; },
    // the hammer falls on nothing: a dry metal click with a little knock behind it
    empty() { const t = ctx.currentTime; nz(sfx, t, 0.025, { f: 3400, q: 5, v: 0.4 }); tone(sfx, t, 0.03, 1150, { f2: 800, type: 'triangle', v: 0.1 }); tone(sfx, t, 0.05, 210, { f2: 120, v: 0.22 }); },
    swap() { nz(sfx, ctx.currentTime, 0.08, { f: 2500, q: 3, v: 0.25 }); },
    throw() { nz(sfx, ctx.currentTime, 0.2, { f: 600, f2: 2000, q: 1, v: 0.25 }); },
    boom() { const t = ctx.currentTime; tone(sfx, t, 0.6, 90, { f2: 30, v: 1 }); nz(sfx, t, 0.7, { type: 'lowpass', f: 2500, f2: 200, v: 0.9 }); for (let k = 0; k < 6; k++) tone(sfx, t + 0.05 + k * 0.04, 0.12, 900 + k * 260, { type: 'triangle', v: 0.08 }); },
    smack() { const t = ctx.currentTime; nz(sfx, t, 0.12, { f: 400, q: 1, v: 0.8 }); tone(sfx, t, 0.1, 200, { f2: 80, v: 0.5 }); },
    whoosh() { nz(sfx, ctx.currentTime, 0.18, { f: 500, f2: 1800, q: 2, v: 0.2 }); },
    hitBeast() { tone(sfx, ctx.currentTime, 0.08, 700 + Math.random() * 300, { f2: 400, type: 'triangle', v: 0.18 }); },
    hitBot() { const t = ctx.currentTime; tone(sfx, t, 0.12, 1300 + Math.random() * 400, { type: 'square', v: 0.07 }); tone(sfx, t, 0.15, 2100, { type: 'triangle', v: 0.06 }); },
    die(kind) { const t = ctx.currentTime; if (kind === 'luchabot') { for (let k = 0; k < 4; k++) tone(sfx, t + k * 0.05, 0.15, 1600 - k * 300, { type: 'square', v: 0.08 }); nz(sfx, t, 0.3, { f: 3000, q: 2, v: 0.25 }); } else { tone(sfx, t, 0.3, 900, { f2: 1500, type: 'triangle', v: 0.25 }); nz(sfx, t + 0.05, 0.3, { type: 'highpass', f: 4000, v: 0.2 }); } },
    bolt() { tone(sfx, ctx.currentTime, 0.18, 600, { f2: 1400, type: 'sawtooth', v: 0.06 }); },
    shieldHit(pan = 0, k = 0.6) {
      const t = ctx.currentTime, out = panBus(pan), amp = 0.65 + 0.35 * Math.max(0, Math.min(1, k));
      tone(out, t, 0.14, 2100, { f2: 820, type: 'sawtooth', v: 0.16 * amp });
      tone(out, t, 0.13, 1450, { f2: 560, type: 'sine', v: 0.22 * amp });
      nz(out, t, 0.06, { type: 'highpass', f: 2400, v: 0.28 * amp });
      tone(out, t, 0.1, 150, { f2: 56, type: 'triangle', v: 0.26 * amp });
    },
    hurt(pan = 0, k = 0.7) {
      const t = ctx.currentTime, out = panBus(pan), amp = 0.7 + 0.35 * Math.max(0, Math.min(1, k));
      tone(out, t, 0.16, 135, { f2: 40, type: 'sine', v: 0.45 * amp });
      tone(out, t, 0.14, 210, { f2: 72, type: 'triangle', v: 0.28 * amp });
      nz(out, t, 0.14, { type: 'bandpass', f: 480, q: 1.1, v: 0.55 * amp });
      nz(out, t, 0.06, { f: 1850, q: 1.5, v: 0.35 * amp });
    },
    shieldDown() {
      const t = ctx.currentTime;
      for (let k = 0; k < 3; k++) tone(sfx, t + k * 0.14, 0.09, 880, { type: 'square', v: 0.16 });
      nz(sfx, t, 0.32, { type: 'bandpass', f: 2400, f2: 320, q: 1.4, v: 0.38 });
      tone(sfx, t, 0.3, 620, { f2: 140, type: 'sawtooth', v: 0.18 });
    },
    alarm() { tone(sfx, ctx.currentTime, 0.08, 1100, { type: 'square', v: 0.07 }); },
    recharge() { tone(sfx, ctx.currentTime, 1.1, 300, { f2: 1600, type: 'sine', v: 0.18, a: 0.08 }); },
    pickup() { const t = ctx.currentTime; tone(sfx, t, 0.08, 1320, { type: 'triangle', v: 0.2 }); tone(sfx, t + 0.07, 0.12, 1760, { type: 'triangle', v: 0.2 }); },
    wave() { const t = ctx.currentTime; [74, 78, 81, 86].forEach((n, k) => horn(t + k * 0.12, n, 0.14 + (k === 3 ? 0.4 : 0), 0.22)); },
    death() { const t = ctx.currentTime; [74, 73, 72, 71].forEach((n, k) => horn(t + k * 0.28, n - 12, 0.3 + (k === 3 ? 0.6 : 0), 0.22)); },
    // v3: the volador's shout, the big landings, La Doña's huff and ¡TORTA! shout, a street dog, the elote man's little horn
    aguila() { const t = ctx.currentTime; horn(t, 79, 0.14, 0.2); horn(t + 0.14, 86, 0.5, 0.24); nz(sfx, t, 0.5, { f: 400, f2: 2200, q: 1.2, v: 0.25 }); },
    thud(big) { const t = ctx.currentTime; tone(sfx, t, big ? 0.9 : 0.6, big ? 48 : 70, { f2: 20, v: 1 }); nz(sfx, t, big ? 0.8 : 0.5, { type: 'lowpass', f: big ? 700 : 1100, f2: 80, v: 1 }); },
    huff() { const t = ctx.currentTime; tone(sfx, t, 0.5, 130, { f2: 85, type: 'sawtooth', v: 0.22, a: 0.05 }); nz(sfx, t, 0.4, { type: 'lowpass', f: 400, v: 0.4 }); },
    // a synthesized two-syllable shout: TOR — then a punching TA. Low, proud, chesty — not comical.
    torta() { const t = ctx.currentTime;
      tone(sfx, t, 0.28, 220, { f2: 170, type: 'sawtooth', v: 0.24, a: 0.04 });
      tone(sfx, t, 0.28, 330, { f2: 250, type: 'square', v: 0.08, a: 0.04 });
      nz(sfx, t, 0.26, { type: 'lowpass', f: 800, v: 0.35 });
      tone(sfx, t + 0.26, 0.34, 290, { f2: 200, type: 'sawtooth', v: 0.26, a: 0.02 });
      tone(sfx, t + 0.26, 0.22, 440, { f2: 300, type: 'triangle', v: 0.1, a: 0.02 });
      horn(t + 0.26, 62, 0.3, 0.2);
      nz(sfx, t + 0.26, 0.3, { type: 'lowpass', f: 900, v: 0.32 });
    },
    bark() { const t = ctx.currentTime; for (const k of [0, 0.16]) { tone(sfx, t + k, 0.09, 520, { f2: 300, type: 'square', v: 0.08 }); nz(sfx, t + k, 0.08, { f: 900, q: 2, v: 0.2 }); } },
    elote() { const t = ctx.currentTime; tone(sfx, t, 0.25, 1568, { type: 'triangle', v: 0.12 }); tone(sfx, t + 0.12, 0.35, 2093, { type: 'triangle', v: 0.1 }); },
    bless() { const t = ctx.currentTime; [76, 81, 85].forEach((n, k) => tone(sfx, t + k * 0.06, 0.5, midi(n), { type: 'sine', v: 0.08, a: 0.05 })); },
    hitmark() { tone(sfx, ctx.currentTime, 0.04, 2600, { type: 'triangle', v: 0.06 }); },
    // ---- the guns. vol: 0..1 (how near), far: 0..1 (how muffled by the distance), low: 0..1 as the magazine runs dry.
    // Each round is the recording (SHOTS) over a synthesised thump, pitched a little differently every time, and sent
    // into the canyon; a far one is mostly canyon. Before the recordings arrive the synth plays the whole round.
    gun(id, vol = 1, far = 0, low = 0) {
      if (id === 'machete' || id === 'martillo') return api.whoosh();
      const t = ctx.currentTime, d = bus(vol, far), j = 0.95 + Math.random() * 0.1, mine = vol >= 0.99 && far <= 0;
      if (low > 0 && mine) tone(d, t, 0.03, 2100 + low * 900, { type: 'square', v: 0.045 });
      const rec = SHOTS[id], shot = ctx.createGain(); shot.connect(d);
      const wet = (rec ? rec[4] : 0.16) * (mine ? 1 : vol * (0.7 + far)); // the send skips the bus, so it takes the distance itself
      { const s = ctx.createGain(); s.gain.value = wet; shot.connect(s).connect(canyonIn()); }
      const space = id === 'laser' || id === 'chispas' || id === 'agujas';
      let tape = shot; // a microphone a few metres off loses the chest thump: put it back under the real guns
      if (rec && !space && clips[rec[0]]) { tape = ctx.createBiquadFilter(); tape.type = 'lowshelf'; tape.frequency.value = 170; tape.gain.value = 7; tape.connect(shot); }
      const taped = !!rec && clip(tape, rec[0], t, rec[1], rec[2] * (0.97 + Math.random() * 0.06), rec[3]);
      // with the tape rolling, the synth keeps its low end and only a whisper of its crack (more of it for the space guns)
      const n = !taped ? 1 : space ? 0.6 : 0.18;
      switch (id) {
        case 'pistol': nz(shot, t, 0.03, { type: 'highpass', f: 3600, v: 0.45 * n }); nz(shot, t, 0.17, { f: 950 * j, q: 0.6, v: 0.8 * n }); tone(shot, t, 0.18, 128 * j, { f2: 38, v: 0.75 }); return nz(shot, t + 0.02, 0.28, { type: 'lowpass', f: 1500, f2: 300, v: 0.16 * n });
        case 'torreta': nz(shot, t, 0.025, { type: 'highpass', f: 3000, v: 0.3 * n }); nz(shot, t, 0.08, { f: 1050 * j, q: 0.6, v: 0.6 * n }); return tone(shot, t, 0.09, 105 * j, { f2: 42, v: 0.65, type: taped ? 'sine' : 'square' });
        case 'rafaga': nz(shot, t, 0.02, { type: 'highpass', f: 4200, v: 0.3 * n }); nz(shot, t, 0.07, { f: 1700 * j, q: 0.9, v: 0.5 * n }); return tone(shot, t, 0.08, (taped ? 120 : 235) * j, { f2: 50, v: 0.45, type: taped ? 'sine' : 'square' });
        case 'escopeta': case 'escopetita': {
          const big = id === 'escopeta';
          nz(shot, t, 0.04, { type: 'highpass', f: 2600, v: 0.55 * n }); nz(shot, t, big ? 0.38 : 0.28, { type: 'lowpass', f: big ? 2300 : 3000, f2: big ? 260 : 420, v: 1 * n });
          tone(shot, t, big ? 0.3 : 0.22, (big ? 86 : 108) * j, { f2: big ? 30 : 40, v: big ? 1 : 0.85 }); return tone(shot, t, 0.1, 190 * j, { f2: 70, type: 'square', v: 0.25 * n });
        }
        case 'francotirador': nz(shot, t, 0.05, { type: 'highpass', f: 3000, v: 0.6 * n }); nz(shot, t, 0.42, { f: 700 * j, q: 0.5, v: 1 * n }); tone(shot, t, 0.34, 145 * j, { f2: 32, v: 1 }); return nz(shot, t + 0.05, 0.8, { type: 'highpass', f: 2500, v: 0.13 * n });
        case 'chispas': tone(shot, t, 0.16, 900 * j, { f2: 250, type: 'sawtooth', v: 0.15 * n }); tone(shot, t, 0.05, 1900 * j, { f2: 700, type: 'square', v: 0.05 * n }); nz(shot, t, 0.04, { f: 4200, q: 3, v: 0.14 * n }); return tone(shot, t, 0.1, 160 * j, { f2: 60, v: 0.35 });
        case 'agujas': tone(shot, t, 0.06, 2600 * j, { f2: 1700, type: 'triangle', v: 0.1 * n }); tone(shot, t, 0.05, 3400, { type: 'sine', v: 0.06 * n }); nz(shot, t, 0.02, { f: 5200, q: 4, v: 0.08 * n }); return tone(shot, t, 0.05, 220 * j, { f2: 90, v: 0.18 });
        case 'cohetes': nz(shot, t, 0.08, { type: 'lowpass', f: 600, v: 0.8 }); nz(shot, t, 0.6, { f: 380, f2: 1500, q: 0.7, v: 0.72 }); return tone(shot, t, 0.26, 74, { f2: 38, v: 0.7 });
        case 'laser': tone(shot, t, 0.5, 220, { f2: 1800, type: 'sawtooth', v: 0.2 * n }); nz(shot, t, 0.5, { f: 3000, q: 2, v: 0.3 * n }); return tone(shot, t, 0.4, 62, { f2: 30, v: 0.75 });
        default: // the rifle
          nz(shot, t, 0.02, { type: 'highpass', f: 4500, v: 0.22 * n }); nz(shot, t, 0.08, { f: 1550 * j, q: 0.7, v: 0.55 * n }); tone(shot, t, 0.09, (taped ? 110 : 165) * j, { f2: 50, v: 0.5, type: taped ? 'sine' : 'square' });
          return nz(shot, t + 0.03, 0.16, { type: 'lowpass', f: 900, f2: 300, v: 0.07 * n });
      }
    },
    // the gun's own noises: magazines, shells, the pump, the bolt, a cell, the rocket tube
    mech(what) {
      const t = ctx.currentTime;
      switch (what) {
        case 'grab': return nz(sfx, t, 0.04, { f: 1700, q: 2, v: 0.1 });
        case 'magout': nz(sfx, t, 0.05, { f: 2600, q: 4, v: 0.3 }); return tone(sfx, t, 0.08, 260, { f2: 120, v: 0.22 });
        case 'magin': nz(sfx, t, 0.06, { f: 2000, q: 4, v: 0.36 }); nz(sfx, t + 0.012, 0.03, { f: 4200, q: 6, v: 0.2 }); return tone(sfx, t, 0.09, 190, { f2: 85, v: 0.38 });
        case 'rack': nz(sfx, t, 0.04, { f: 3400, q: 5, v: 0.3 }); tone(sfx, t, 0.05, 240, { f2: 130, v: 0.18 }); nz(sfx, t + 0.07, 0.05, { f: 2800, q: 5, v: 0.36 }); return tone(sfx, t + 0.07, 0.08, 170, { f2: 75, v: 0.34 });
        case 'shell': nz(sfx, t, 0.05, { f: 1500, q: 3, v: 0.28 }); tone(sfx, t, 0.04, 420, { type: 'triangle', v: 0.1 }); return tone(sfx, t + 0.01, 0.06, 150, { f2: 90, v: 0.2 });
        case 'pump': nz(sfx, t, 0.06, { f: 2200, q: 4, v: 0.32 }); tone(sfx, t, 0.08, 150, { f2: 80, v: 0.3 }); nz(sfx, t + 0.14, 0.07, { f: 2600, q: 4, v: 0.38 }); return tone(sfx, t + 0.14, 0.1, 130, { f2: 62, v: 0.42 });
        case 'bolt': nz(sfx, t, 0.05, { f: 3000, q: 5, v: 0.28 }); tone(sfx, t, 0.05, 230, { f2: 140, v: 0.14 }); nz(sfx, t + 0.17, 0.05, { f: 2400, q: 5, v: 0.3 }); nz(sfx, t + 0.3, 0.04, { f: 3300, q: 5, v: 0.26 }); return tone(sfx, t + 0.3, 0.08, 180, { f2: 85, v: 0.3 });
        case 'cell': nz(sfx, t, 0.04, { f: 2600, q: 4, v: 0.22 }); return tone(sfx, t, 0.14, 500, { f2: 1400, type: 'square', v: 0.06 });
        case 'vent': return nz(sfx, t, 0.5, { type: 'highpass', f: 3200, f2: 1500, v: 0.13 });
        case 'hum': return tone(sfx, t, 0.26, 220, { f2: 660, type: 'sawtooth', v: 0.05, a: 0.05 });
        case 'clunk': tone(sfx, t, 0.12, 140, { f2: 70, v: 0.4 }); return nz(sfx, t, 0.08, { type: 'lowpass', f: 800, v: 0.4 });
        case 'tubein': nz(sfx, t, 0.2, { f: 500, f2: 1400, q: 2, v: 0.25 }); tone(sfx, t + 0.18, 0.12, 130, { f2: 70, v: 0.4 }); return nz(sfx, t + 0.18, 0.07, { type: 'lowpass', f: 800, v: 0.35 });
        default: return undefined;
      }
    },
    // brass on the ground a moment later (a shotgun shell is a duller knock)
    casing(kind, after = 0.35) {
      const t = ctx.currentTime + after;
      if (kind === 'shell') { tone(sfx, t, 0.05, 680, { f2: 520, type: 'triangle', v: 0.07 }); return nz(sfx, t, 0.04, { f: 1200, q: 2, v: 0.08 }); }
      const f = 4600 + Math.random() * 1400; [0, 0.07, 0.12].forEach((dt, k) => tone(sfx, t + dt, 0.05, f * (1 + k * 0.04), { v: 0.035 / (k + 1) }));
    },
    kill() { const t = ctx.currentTime; tone(sfx, t, 0.06, 620, { type: 'triangle', v: 0.13 }); tone(sfx, t + 0.055, 0.12, 930, { type: 'triangle', v: 0.12 }); },
    charge() { tone(sfx, ctx.currentTime, 0.8, 200, { f2: 1600, type: 'square', v: 0.05, a: 0.05 }); },
    lunge() { nz(sfx, ctx.currentTime, 0.25, { f: 400, f2: 2600, q: 1.5, v: 0.4 }); },
    slash() { const t = ctx.currentTime; tone(sfx, t, 0.2, 1400, { f2: 300, type: 'sawtooth', v: 0.15 }); nz(sfx, t, 0.15, { f: 2600, q: 2, v: 0.4 }); },
    slam() { const t = ctx.currentTime; tone(sfx, t, 0.7, 70, { f2: 25, v: 1 }); nz(sfx, t, 0.6, { type: 'lowpass', f: 900, f2: 100, v: 1 }); tone(sfx, t, 0.5, 500, { f2: 120, type: 'triangle', v: 0.2 }); },
    stick() { const t = ctx.currentTime; tone(sfx, t, 0.08, 500, { type: 'square', v: 0.1 }); tone(sfx, t + 0.09, 0.08, 500, { type: 'square', v: 0.1 }); },
    bounce(v = 0.6) { // the piñata off the ground: paper, and the candy inside
      const t = ctx.currentTime; tone(sfx, t, 0.06, 260, { f2: 170, type: 'triangle', v: 0.16 * v + 0.04 }); nz(sfx, t, 0.05, { f: 700, q: 1, v: 0.2 * v + 0.05 });
      for (let k = 0; k < 3; k++) nz(sfx, t + 0.02 + k * 0.03, 0.02, { f: 4800 + Math.random() * 1500, q: 6, v: 0.07 * v });
    },
    combine() { const t = ctx.currentTime; for (let k = 0; k < 5; k++) tone(sfx, t + k * 0.03, 0.1, 3000 - k * 300, { type: 'triangle', v: 0.1 }); api.boom(); },
    headshot() { const t = ctx.currentTime; tone(sfx, t, 0.07, 2900, { type: 'square', v: 0.09 }); tone(sfx, t + 0.05, 0.16, 4200, { type: 'sine', v: 0.14 }); },
    // the night things
    shriek() { const t = ctx.currentTime; tone(sfx, t, 0.45, 1900, { f2: 3400, type: 'sawtooth', v: 0.09 }); tone(sfx, t, 0.45, 2300, { f2: 1500, type: 'square', v: 0.05 }); nz(sfx, t, 0.4, { f: 3500, q: 3, v: 0.25 }); },
    wail() { const t = ctx.currentTime; tone(sfx, t, 2.2, 520, { f2: 360, type: 'sine', v: 0.16, a: 0.4 }); tone(sfx, t + 0.05, 2.2, 780, { f2: 540, type: 'triangle', v: 0.06, a: 0.5 }); nz(sfx, t, 2.0, { f: 900, q: 6, v: 0.08 }); },
    screech() { const t = ctx.currentTime; tone(sfx, t, 0.6, 2400, { f2: 1200, type: 'sawtooth', v: 0.08 }); nz(sfx, t, 0.6, { f: 2800, q: 4, v: 0.3 }); },
    growl() { const t = ctx.currentTime; tone(sfx, t, 0.9, 70, { f2: 55, type: 'sawtooth', v: 0.25 }); nz(sfx, t, 0.8, { type: 'lowpass', f: 300, v: 0.6 }); },
    howl() { tone(sfx, ctx.currentTime, 1.4, 420, { f2: 760, type: 'triangle', v: 0.15, a: 0.3 }); },
    honk() { const t = ctx.currentTime; for (const k of [0, 0.25]) { tone(sfx, t + k, 0.2, 392, { type: 'square', v: 0.1 }); tone(sfx, t + k, 0.2, 494, { type: 'square', v: 0.08 }); } },
    engine() { tone(sfx, ctx.currentTime, 0.5, 55, { f2: 80, type: 'sawtooth', v: 0.08 }); },
    beep(hi) { tone(sfx, ctx.currentTime, 0.12, hi ? 1320 : 880, { type: 'square', v: 0.08 }); },
    night() { const t = ctx.currentTime; [62, 61, 57, 56].forEach((n, k) => tone(sfx, t + k * 0.35, 0.8, midi(n - 12), { type: 'triangle', v: 0.18, a: 0.1 })); },
    rumble() { const t = ctx.currentTime; nz(sfx, t, 1.1, { type: 'lowpass', f: 180, f2: 70, v: 0.7 }); tone(sfx, t, 1.0, 48, { f2: 32, type: 'sine', v: 0.28, a: 0.15 }); },
    gurgle() { const t = ctx.currentTime; for (let k = 0; k < 5; k++) { nz(sfx, t + k * 0.14, 0.16, { f: 400 + k * 80, q: 4, v: 0.22 }); tone(sfx, t + k * 0.14, 0.12, 180 + k * 40, { f2: 90, type: 'sine', v: 0.08 }); } },
    blow() { const t = ctx.currentTime; nz(sfx, t, 1.6, { type: 'lowpass', f: 1400, f2: 280, v: 0.95 }); tone(sfx, t, 0.9, 70, { f2: 28, v: 0.7 }); nz(sfx, t, 0.7, { f: 900, f2: 2200, q: 1.2, v: 0.45 }); api.whoosh(); },
    spicy() {
      const t = ctx.currentTime;
      nz(sfx, t, 0.35, { type: 'highpass', f: 1800, f2: 4000, v: 0.35 });
      tone(sfx, t, 0.2, 900, { f2: 500, type: 'sawtooth', v: 0.12 });
      tone(sfx, t + 0.08, 0.35, 420, { f2: 180, type: 'square', v: 0.1 });
      nz(sfx, t + 0.15, 0.5, { type: 'lowpass', f: 900, f2: 200, v: 0.28 });
    },
    schnuttin() {
      const t = ctx.currentTime;
      // A bouncy original fanfare that plays with the spoken title. Not a quote of any other jingle.
      [67, 71, 74, 79, 74, 83, 86].forEach((n, k) => tone(sfx, t + k * 0.09, 0.18, midi(n), { type: 'square', v: 0.16 }));
      tone(sfx, t + 0.7, 0.4, midi(79), { type: 'triangle', v: 0.12, a: 0.04 });
      nz(sfx, t, 0.3, { f: 1400, q: 2, v: 0.15 });
    },
    caballos() {
      const t = ctx.currentTime;
      nz(sfx, t, 2.4, { type: 'lowpass', f: 500, f2: 140, v: 0.95 });
      tone(sfx, t, 1.6, 60, { f2: 28, v: 0.7, a: 0.08 });
      nz(sfx, t + 0.4, 2.0, { f: 700, f2: 1800, q: 0.8, v: 0.45 });
      for (let k = 0; k < 8; k++) tone(sfx, t + 0.15 + k * 0.18, 0.3, 180 + (k % 3) * 40, { f2: 70, type: 'sine', v: 0.1 });
      horn(t + 0.2, 62, 0.8, 0.18); horn(t + 0.7, 67, 1.1, 0.2);
    },
    // Frantic original chiptune for EL MAZO DE LA FERIA. A short looping riff in
    // stacked fifths — not the well-known carnival item theme from other games.
    mazoStart() {
      if (api._mazoOn) return;
      api._mazoOn = true;
      const bar = 0.86;
      const play = () => {
        if (!api._mazoOn) return;
        const t0 = ctx.currentTime;
        const melody = [76, 81, 76, 84, 81, 76, 79, 72, 76, 81, 88, 84, 81, 79, 76, 72];
        melody.forEach((n, i) => tone(sfx, t0 + i * (bar / 16), 0.06, midi(n), { type: 'square', v: 0.11 }));
        [48, 48, 43, 48].forEach((n, i) => tone(sfx, t0 + i * (bar / 4), 0.16, midi(n), { type: 'triangle', v: 0.08 }));
        api._mazoTimer = setTimeout(play, bar * 1000);
      };
      play();
    },
    mazoStop() {
      api._mazoOn = false;
      if (api._mazoTimer) { clearTimeout(api._mazoTimer); api._mazoTimer = null; }
    },
    barrelKick() {
      const t = ctx.currentTime;
      tone(sfx, t, 0.16, 130, { f2: 65, type: 'triangle', v: 0.5 });
      nz(sfx, t, 0.22, { f: 500, f2: 240, q: 1.4, v: 0.38 });
    },
    barrelBoom() {
      const t = ctx.currentTime;
      tone(sfx, t, 0.4, 110, { f2: 36, type: 'triangle', v: 0.8 });
      nz(sfx, t, 0.45, { type: 'bandpass', f: 950, f2: 220, q: 0.9, v: 0.75 });
      for (let k = 0; k < 4; k++) tone(sfx, t + 0.04 + k * 0.04, 0.09, 680 + k * 190, { type: 'triangle', v: 0.09 });
    },
    salsaPour() {
      const t = ctx.currentTime;
      nz(sfx, t, 0.35, { type: 'highpass', f: 1900, f2: 3600, v: 0.25 });
      for (let k = 0; k < 3; k++) tone(sfx, t + k * 0.06, 0.09, 260 + k * 55, { f2: 180, type: 'sine', v: 0.16 });
    },
    close() { clearTimeout(clipTimer); api.mazoStop(); if (el) { el.pause(); el.src = ''; } ctx.close().catch(() => {}); },
  };
  return api;
}
