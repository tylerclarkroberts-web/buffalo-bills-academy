"""Master CC0 1.0 audio slices and rebuild shaft-field.mp3 field beds using pure NumPy + wave."""
import json
import math
import os
import sys
import wave
import numpy as np

SR = 44100


def read_wav_stereo(path):
    with wave.open(path, "rb") as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        n = w.getnframes()
        raw = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, ch).astype(np.float32) / 32768.0
    if ch == 1:
        raw = np.repeat(raw, 2, axis=1)
    elif ch > 2:
        raw = raw[:, :2]
    if sr != SR:
        # Linear resample fallback if any input differs from 44100 Hz.
        new_n = int(round(len(raw) * SR / sr))
        t_old = np.linspace(0, 1, len(raw), endpoint=False)
        t_new = np.linspace(0, 1, new_n, endpoint=False)
        raw = np.column_stack([np.interp(t_new, t_old, raw[:, 0]), np.interp(t_new, t_old, raw[:, 1])]).astype(np.float32)
    return raw


def write_wav(path, data, stereo=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if stereo:
        arr = data if data.ndim == 2 else np.column_stack([data, data])
        ch = 2
    else:
        arr = data.mean(axis=1) if data.ndim == 2 else data
        ch = 1
    clipped = np.clip(arr, -0.995, 0.995)
    pcm = np.round(clipped * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(ch)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def slice_audio(arr, start_s, dur_s):
    i0 = max(0, int(round(start_s * SR)))
    n = max(1, int(round(dur_s * SR)))
    seg = arr[i0 : i0 + n].copy()
    if len(seg) < n:
        pad = np.zeros((n - len(seg), seg.shape[1]), dtype=np.float32) if seg.ndim == 2 else np.zeros(n - len(seg), dtype=np.float32)
        seg = np.concatenate([seg, pad], axis=0)
    return seg


def fft_band(arr, hp=0.0, lp=0.0):
    if hp <= 0 and lp <= 0:
        return arr
    n = len(arr)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    gain = np.ones_like(freqs, dtype=np.float32)
    if hp > 0:
        # Smooth 2nd-order-like transition around hp
        w_lo = hp * 0.65
        w_hi = hp * 1.45
        mask = np.clip((freqs - w_lo) / max(1.0, w_hi - w_lo), 0.0, 1.0)
        gain *= 0.5 - 0.5 * np.cos(np.pi * mask)
        gain[freqs < w_lo] = 0.0
    if lp > 0:
        w_lo = lp * 0.72
        w_hi = lp * 1.45
        mask = np.clip((freqs - w_lo) / max(1.0, w_hi - w_lo), 0.0, 1.0)
        gain *= 0.5 + 0.5 * np.cos(np.pi * mask)
        gain[freqs > w_hi] = 0.0
    if arr.ndim == 2:
        out = np.empty_like(arr)
        for c in range(2):
            spec = np.fft.rfft(arr[:, c])
            out[:, c] = np.fft.irfft(spec * gain, n=n)
        return out.astype(np.float32)
    spec = np.fft.rfft(arr)
    return np.fft.irfft(spec * gain, n=n).astype(np.float32)


def fade_linear_cos(arr, fade_in_s=0.006, fade_out_s=0.04, exp_tail=False):
    n = len(arr)
    fi = min(n // 3, max(0, int(round(fade_in_s * SR))))
    fo = min(n // 2, max(0, int(round(fade_out_s * SR))))
    env = np.ones(n, dtype=np.float32)
    if fi > 0:
        t = np.linspace(0.0, 1.0, fi, dtype=np.float32)
        env[:fi] = 0.5 - 0.5 * np.cos(np.pi * t)
    if fo > 0:
        t = np.linspace(0.0, 1.0, fo, dtype=np.float32)
        curve = (0.5 + 0.5 * np.cos(np.pi * t))
        if exp_tail:
            curve = curve * np.exp(-3.2 * t)
        env[n - fo :] = curve
    return (arr * env[:, None] if arr.ndim == 2 else arr * env).astype(np.float32)


def fade_equal_power(arr, edge_s=2.0):
    n = len(arr)
    k = min(n // 2, max(1, int(round(edge_s * SR))))
    t = np.linspace(0.0, 0.5 * math.pi, k, dtype=np.float32)
    env = np.ones(n, dtype=np.float32)
    env[:k] = np.sin(t)
    env[n - k :] = np.cos(t)
    return (arr * env[:, None] if arr.ndim == 2 else arr * env).astype(np.float32)


def normalize(arr, target_peak=0.84, target_rms=None, max_gain=24.0):
    arr = arr - np.mean(arr, axis=0, keepdims=True)
    rms = float(np.sqrt(np.mean(arr ** 2)))
    peak = float(np.max(np.abs(arr)))
    if peak < 1e-6 or rms < 1e-6:
        return arr
    gain = target_peak / peak
    if target_rms is not None:
        gain = min(gain, target_rms / rms)
    gain = min(gain, max_gain)
    return (arr * gain).astype(np.float32)


def main():
    wav_dir, master_dir, orig_field_wav = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(master_dir, exist_ok=True)
    cache = {}

    def get(fid):
        if fid not in cache:
            cache[fid] = read_wav_stereo(os.path.join(wav_dir, f"{fid}.wav"))
        return cache[fid]

    def mono_slice(fid, start_s, dur_s, hp=0.0, lp=0.0, fi=0.005, fo=0.04, exp_tail=False, peak=0.84, rms=None):
        s = slice_audio(get(fid), start_s, dur_s).mean(axis=1)
        s = s - np.mean(s)
        s = fft_band(s, hp=hp, lp=lp)
        s = fade_linear_cos(s, fi, fo, exp_tail=exp_tail)
        return normalize(s, target_peak=peak, target_rms=rms)

    def stereo_bed(fid, start_s, dur_s, hp=40.0, lp=16000.0, rms=0.10, peak=0.50):
        s = slice_audio(get(fid), start_s, dur_s)
        s = s - np.mean(s, axis=0, keepdims=True)
        s = fft_band(s, hp=hp, lp=lp)
        cur_rms = float(np.sqrt(np.mean(s ** 2)))
        if cur_rms > 1e-6:
            gain = min(40.0, rms / cur_rms)
            s = np.tanh((s * gain) / peak) * peak
        return fade_equal_power(s.astype(np.float32), 2.0)

    def mix_mono(layers, peak=0.85, rms=None):
        n = max(len(x) for x in layers)
        out = np.zeros(n, dtype=np.float32)
        for x in layers:
            out[: len(x)] += x
        return normalize(out, target_peak=peak, target_rms=rms)

    manifest = []

    def emit(name, data, stereo=False):
        out_path = os.path.join(master_dir, f"{name}.wav")
        write_wav(out_path, data, stereo=stereo)
        manifest.append((name, stereo, len(data) / SR))

    # 1. Biome ambient beds (stereo, 2.0s equal-power crossfade ends)
    amb_jungle_a = stereo_bed("619311", 10.0, 14.0, hp=60, lp=14500, rms=0.11, peak=0.44)
    amb_jungle_b = stereo_bed("422048", 0.2, 14.0, hp=140, lp=14000, rms=0.06, peak=0.28)
    emit("ambJungle", fade_equal_power(normalize(amb_jungle_a + 0.55 * amb_jungle_b, target_peak=0.46, target_rms=0.13), 2.0), stereo=True)

    amb_marsh_a = stereo_bed("148318", 4.0, 15.0, hp=55, lp=13000, rms=0.10, peak=0.42)
    amb_marsh_b = stereo_bed("32655", 12.0, 15.0, hp=180, lp=12000, rms=0.055, peak=0.28)
    emit("ambMarsh", fade_equal_power(normalize(amb_marsh_a + 0.5 * amb_marsh_b, target_peak=0.46, target_rms=0.12), 2.0), stereo=True)

    emit("ambRiver", stereo_bed("826443", 5.0, 14.0, hp=90, lp=14000, rms=0.13, peak=0.46), stereo=True)
    emit("ambCoast", stereo_bed("824106", 8.0, 15.0, hp=45, lp=11000, rms=0.13, peak=0.46), stereo=True)

    amb_wind_a = stereo_bed("459981", 10.0, 14.0, hp=45, lp=3600, rms=0.12, peak=0.44)
    amb_wind_b = stereo_bed("181801", 6.0, 14.0, hp=75, lp=5500, rms=0.07, peak=0.30)
    emit("ambWind", fade_equal_power(normalize(0.75 * amb_wind_a + 0.65 * amb_wind_b, target_peak=0.46, target_rms=0.13), 2.0), stereo=True)

    # 2. 3D directional jungle & wetland spot calls
    emit("jungleBird0", mono_slice("874260", 0.04, 2.0, hp=260, lp=11000, fi=0.015, fo=0.18, peak=0.78))
    emit("jungleBird1", mono_slice("549881", 9.02, 1.45, hp=300, lp=11500, fi=0.015, fo=0.18, peak=0.78))
    emit("jungleFrog0", mono_slice("354132", 0.54, 0.85, hp=140, lp=6500, fi=0.01, fo=0.12, peak=0.78))
    emit("jungleFrog1", mono_slice("361117", 0.01, 0.72, hp=140, lp=6500, fi=0.01, fo=0.12, peak=0.78))
    emit("foliageRustle0", mono_slice("106114", 0.00, 0.55, hp=220, lp=9500, fi=0.012, fo=0.12, peak=0.74))
    emit("foliageRustle1", mono_slice("59315", 1.32, 0.72, hp=220, lp=9500, fi=0.012, fo=0.14, peak=0.74))

    # 3. Dinosaur footsteps (3 weight tiers x 3 takes)
    emit("dinoStepLight0", mono_slice("736279", 3.10, 0.24, hp=130, lp=9000, fi=0.004, fo=0.06, exp_tail=True, peak=0.80, rms=0.18))
    emit("dinoStepLight1", mono_slice("736279", 4.14, 0.24, hp=130, lp=9000, fi=0.004, fo=0.06, exp_tail=True, peak=0.80, rms=0.18))
    emit("dinoStepLight2", mono_slice("530589", 3.22, 0.24, hp=120, lp=8500, fi=0.004, fo=0.06, exp_tail=True, peak=0.80, rms=0.18))

    emit("dinoStepMed0", mono_slice("75266", 1.34, 0.36, hp=48, lp=4200, fi=0.005, fo=0.11, exp_tail=True, peak=0.84, rms=0.22))
    emit("dinoStepMed1", mono_slice("75266", 2.04, 0.36, hp=48, lp=4200, fi=0.005, fo=0.11, exp_tail=True, peak=0.84, rms=0.22))
    emit("dinoStepMed2", mix_mono([
        mono_slice("548384", 4.14, 0.36, hp=55, lp=4500, fi=0.005, fo=0.10, exp_tail=True, peak=0.68),
        mono_slice("504626", 0.33, 0.36, hp=38, lp=260, fi=0.006, fo=0.14, exp_tail=True, peak=0.58),
    ], peak=0.84, rms=0.22))

    # Colossal sauropods: heavy organic log/body-on-earth impact + short <105 Hz subterranean tail
    sub_tail_a = mono_slice("483287", 1.00, 0.62, hp=28, lp=105, fi=0.025, fo=0.32, exp_tail=True, peak=0.45)
    sub_tail_b = mono_slice("483287", 4.20, 0.62, hp=28, lp=105, fi=0.025, fo=0.32, exp_tail=True, peak=0.45)
    emit("dinoStepHeavy0", mix_mono([
        mono_slice("584891", 3.80, 0.62, hp=30, lp=2400, fi=0.006, fo=0.22, exp_tail=True, peak=0.82),
        sub_tail_a,
    ], peak=0.88, rms=0.26))
    emit("dinoStepHeavy1", mix_mono([
        mono_slice("584891", 7.20, 0.62, hp=30, lp=2400, fi=0.006, fo=0.22, exp_tail=True, peak=0.82),
        sub_tail_b,
    ], peak=0.88, rms=0.26))
    emit("dinoStepHeavy2", mix_mono([
        mono_slice("504626", 0.33, 0.60, hp=28, lp=1800, fi=0.006, fo=0.22, exp_tail=True, peak=0.82),
        sub_tail_a,
    ], peak=0.88, rms=0.26))

    # 4. Weather: variable thunder cracks & distant rolls + volcanic crater rumbles & sizzle
    emit("thunderCrack", mono_slice("243614", 7.34, 3.60, hp=32, lp=14000, fi=0.006, fo=0.85, peak=0.90))
    emit("thunderCrack2", mono_slice("486275", 0.68, 3.55, hp=32, lp=12000, fi=0.008, fo=0.80, peak=0.88))
    emit("thunderRoll0", mono_slice("438748", 0.60, 3.80, hp=28, lp=3200, fi=0.09, fo=1.10, peak=0.84))
    emit("thunderRoll1", mono_slice("675994", 0.02, 3.80, hp=28, lp=2800, fi=0.08, fo=1.00, peak=0.84))
    emit("thunderRoll2", mono_slice("438744", 6.50, 4.10, hp=28, lp=2400, fi=0.12, fo=1.15, peak=0.84))

    emit("volcanoRumble", mono_slice("675740", 0.35, 3.20, hp=28, lp=1600, fi=0.08, fo=0.90, peak=0.84))
    emit("volcanoRumble2", mono_slice("438689", 2.15, 3.40, hp=28, lp=1400, fi=0.09, fo=0.95, peak=0.84))
    emit("volcanoRumble3", mix_mono([
        mono_slice("483287", 1.20, 3.30, hp=26, lp=650, fi=0.11, fo=0.95, peak=0.72),
        mono_slice("222521", 0.35, 3.30, hp=30, lp=380, fi=0.10, fo=0.95, peak=0.45),
    ], peak=0.84))
    emit("lavaSizzle", mono_slice("137262", 20.00, 1.80, hp=180, lp=13000, fi=0.04, fo=0.35, peak=0.80))

    # 5. Player movement, water, rail, camp & creature foley
    emit("bootStep0", mono_slice("530589", 2.04, 0.22, hp=95, lp=9500, fi=0.004, fo=0.05, exp_tail=True, peak=0.80, rms=0.18))
    emit("bootStep1", mono_slice("530589", 6.24, 0.22, hp=95, lp=9500, fi=0.004, fo=0.05, exp_tail=True, peak=0.80, rms=0.18))
    emit("bootStep2", mono_slice("530589", 8.28, 0.22, hp=95, lp=9500, fi=0.004, fo=0.05, exp_tail=True, peak=0.80, rms=0.18))
    emit("bootStep3", mono_slice("545511", 1.92, 0.22, hp=95, lp=9500, fi=0.004, fo=0.05, exp_tail=True, peak=0.80, rms=0.18))

    emit("wadeStep0", mono_slice("861369", 0.66, 0.40, hp=120, lp=11000, fi=0.006, fo=0.12, peak=0.80))
    emit("wadeStep1", mono_slice("861369", 3.48, 0.40, hp=120, lp=11000, fi=0.006, fo=0.12, peak=0.80))
    emit("waterPlunge", mix_mono([
        mono_slice("505708", 0.40, 1.50, hp=70, lp=11000, fi=0.005, fo=0.35, peak=0.78),
        mono_slice("718503", 0.00, 0.62, hp=90, lp=11000, fi=0.004, fo=0.15, peak=0.55),
    ], peak=0.85))
    emit("tidalSweep", mono_slice("412308", 3.50, 2.10, hp=60, lp=9500, fi=0.10, fo=0.45, peak=0.82))
    emit("waterDrip0", mono_slice("792924", 0.00, 0.28, hp=180, lp=12000, fi=0.003, fo=0.06, peak=0.78))
    emit("waterDrip1", mono_slice("792927", 0.00, 0.26, hp=180, lp=12000, fi=0.003, fo=0.06, peak=0.78))

    emit("mineCart", mono_slice("25824", 6.80, 1.85, hp=75, lp=10000, fi=0.04, fo=0.25, peak=0.84))
    emit("railJoint0", mono_slice("157912", 1.82, 0.26, hp=110, lp=9500, fi=0.004, fo=0.06, peak=0.82))
    emit("railJoint1", mono_slice("157912", 12.66, 0.26, hp=110, lp=9500, fi=0.004, fo=0.06, peak=0.82))
    emit("cartBrake", mono_slice("625616", 0.86, 0.96, hp=140, lp=8500, fi=0.02, fo=0.22, peak=0.82))
    emit("mineGate", mix_mono([
        mono_slice("456816", 0.95, 2.35, hp=65, lp=7500, fi=0.015, fo=0.35, peak=0.80),
        mono_slice("399460", 0.00, 2.10, hp=85, lp=6500, fi=0.02, fo=0.40, peak=0.32),
    ], peak=0.84))
    # Punch clock: mechanical lever ker-chunk followed by vintage brass typewriter bell
    lever = mono_slice("676412", 3.96, 0.45, hp=80, lp=8500, fi=0.004, fo=0.08, peak=0.78)
    bell = mono_slice("345955", 0.00, 1.05, hp=260, lp=13000, fi=0.003, fo=0.28, peak=0.75)
    punch = np.zeros(int(round(1.45 * SR)), dtype=np.float32)
    punch[: len(lever)] += lever
    off = int(round(0.32 * SR))
    punch[off : off + len(bell)] += bell[: len(punch) - off]
    emit("punchClock", normalize(punch, target_peak=0.85))
    emit("cardStamp", mono_slice("676412", 6.18, 0.22, hp=90, lp=8500, fi=0.003, fo=0.05, peak=0.82))

    # Two-blast industrial steam whistle crafted from Bidone/71778
    blast = mono_slice("71778", 0.42, 0.92, hp=160, lp=10000, fi=0.02, fo=0.14, peak=0.82)
    short_blast = mono_slice("71778", 0.42, 0.56, hp=160, lp=10000, fi=0.02, fo=0.10, peak=0.78)
    whistle = np.zeros(int(round(2.15 * SR)), dtype=np.float32)
    whistle[: len(short_blast)] += short_blast
    w_off = int(round(0.72 * SR))
    whistle[w_off : w_off + len(blast)] += blast[: len(whistle) - w_off]
    emit("lunchWhistle", normalize(whistle, target_peak=0.84))

    emit("clothDash0", mono_slice("19290", 0.00, 0.28, hp=140, lp=11000, fi=0.005, fo=0.07, peak=0.78))
    emit("clothDash1", mono_slice("19290", 1.26, 0.28, hp=140, lp=11000, fi=0.005, fo=0.07, peak=0.78))
    emit("wingFlap0", mono_slice("463381", 2.66, 0.36, hp=100, lp=9000, fi=0.006, fo=0.10, peak=0.80))
    emit("wingFlap1", mono_slice("463381", 3.34, 0.36, hp=100, lp=9000, fi=0.006, fo=0.10, peak=0.80))
    emit("fieldHit", mono_slice("504626", 0.33, 0.28, hp=45, lp=4200, fi=0.003, fo=0.08, exp_tail=True, peak=0.86))

    emit("raptorHiss", mix_mono([
        mono_slice("740195", 0.03, 1.15, hp=220, lp=11500, fi=0.01, fo=0.20, peak=0.78),
        mono_slice("581157", 0.04, 0.48, hp=300, lp=11500, fi=0.008, fo=0.10, peak=0.52),
    ], peak=0.84))
    emit("spinoGrowl", mix_mono([
        mono_slice("734900", 0.54, 1.85, hp=42, lp=4200, fi=0.025, fo=0.35, peak=0.74),
        mono_slice("527844", 1.20, 1.70, hp=45, lp=2600, fi=0.04, fo=0.35, peak=0.45),
    ], peak=0.85))
    emit("dinoCrunch", mix_mono([
        mono_slice("718593", 0.06, 0.65, hp=110, lp=10000, fi=0.004, fo=0.15, peak=0.78),
        mono_slice("504626", 0.33, 0.55, hp=40, lp=800, fi=0.005, fo=0.18, exp_tail=True, peak=0.65),
    ], peak=0.86))
    bleat = mono_slice("691476", 0.00, 0.78, hp=160, lp=8500, fi=0.008, fo=0.12, peak=0.78)
    umbrella = mono_slice("19290", 1.26, 0.42, hp=240, lp=11000, fi=0.01, fo=0.10, peak=0.42)
    faun = np.zeros(int(round(1.15 * SR)), dtype=np.float32)
    faun[: len(bleat)] += bleat
    u_off = int(round(0.55 * SR))
    faun[u_off : u_off + len(umbrella)] += umbrella[: len(faun) - u_off]
    emit("faunBleat", normalize(faun, target_peak=0.84))
    emit("clockRewind", mono_slice("847217", 36.06, 1.32, hp=220, lp=12000, fi=0.01, fo=0.18, peak=0.82))
    emit("sharkBreach", mix_mono([
        mono_slice("718503", 0.00, 0.66, hp=65, lp=11000, fi=0.004, fo=0.18, peak=0.82),
        mono_slice("718593", 0.06, 0.48, hp=120, lp=7000, fi=0.005, fo=0.12, peak=0.62),
    ], peak=0.86))

    # 6. Rebuild shaft-field.wav preserving camp [38.295..] and dusk [69.34..] verbatim
    orig_field = read_wav_stereo(orig_field_wav)
    gap_n = int(round(0.125 * SR))
    canopy_a = stereo_bed("619311", 32.0, 13.2, hp=65, lp=14500, rms=0.11, peak=0.44)
    canopy_b = stereo_bed("853114", 2.0, 13.2, hp=110, lp=14500, rms=0.075, peak=0.34)
    canopy = fade_equal_power(normalize(0.75 * canopy_a + 0.65 * canopy_b, target_peak=0.46, target_rms=0.125), 2.0)

    swamp_a = stereo_bed("462889", 6.0, 15.6, hp=75, lp=13500, rms=0.10, peak=0.42)
    swamp_b = stereo_bed("32655", 24.0, 15.6, hp=160, lp=12000, rms=0.065, peak=0.30)
    swamp = fade_equal_power(normalize(0.78 * swamp_a + 0.55 * swamp_b, target_peak=0.46, target_rms=0.12), 2.0)

    rain_a = stereo_bed("615747", 14.0, 9.12, hp=110, lp=14000, rms=0.10, peak=0.42)
    rain_b = stereo_bed("667775", 10.0, 9.12, hp=120, lp=14000, rms=0.08, peak=0.36)
    rain = fade_equal_power(normalize(0.75 * rain_a + 0.65 * rain_b, target_peak=0.46, target_rms=0.12), 2.0)

    camp_start = int(round(38.295 * SR))
    tail_music = orig_field[camp_start:]
    silence_gap = np.zeros((gap_n, 2), dtype=np.float32)
    field_full = np.concatenate([canopy, silence_gap, swamp, silence_gap, rain, silence_gap, tail_music], axis=0)
    # Pad/align exactly so camp starts at 38.295s
    expected_prefix = len(canopy) + gap_n + len(swamp) + gap_n + len(rain) + gap_n
    assert abs(expected_prefix - camp_start) <= 4, f"Alignment drift: {expected_prefix} vs {camp_start}"
    emit("shaft-field", field_full, stereo=True)

    with open(os.path.join(master_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Mastered {len(manifest)} WAV targets into {master_dir}")


if __name__ == "__main__":
    main()
