"""Master El Halo CC0 1.0 foley & seamless stereo canyon ambience loops using pure NumPy + wave."""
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


def fade_linear_cos(arr, fade_in_s=0.005, fade_out_s=0.04, exp_tail=False):
    n = len(arr)
    fi = min(n // 3, max(0, int(round(fade_in_s * SR))))
    fo = min(n // 2, max(0, int(round(fade_out_s * SR))))
    env = np.ones(n, dtype=np.float32)
    if fi > 0:
        t = np.linspace(0.0, 1.0, fi, dtype=np.float32)
        env[:fi] = 0.5 - 0.5 * np.cos(np.pi * t)
    if fo > 0:
        t = np.linspace(0.0, 1.0, fo, dtype=np.float32)
        curve = 0.5 + 0.5 * np.cos(np.pi * t)
        if exp_tail:
            curve = curve * np.exp(-3.2 * t)
        env[n - fo :] = curve
    return (arr * env[:, None] if arr.ndim == 2 else arr * env).astype(np.float32)


def normalize(arr, target_peak=0.84, target_rms=None, max_gain=28.0):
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


def trim_active(arr, floor=0.004):
    mono = np.abs(arr.mean(axis=1)) if arr.ndim == 2 else np.abs(arr)
    peak = float(np.max(mono))
    if peak < 1e-6:
        return arr
    idx = np.where(mono > peak * floor)[0]
    if len(idx) == 0:
        return arr
    return arr[max(0, int(idx[0]) - int(0.05 * SR)) : min(len(arr), int(idx[-1]) + int(0.1 * SR))]


def find_bursts(mono, min_gap_s=0.22):
    """Return onset sample indices for distinct transient/energy bursts in a mono signal."""
    n = len(mono)
    win = max(1, int(0.01 * SR))
    pad = np.pad(mono ** 2, (0, win - 1))
    cs = np.cumsum(pad)
    env = np.sqrt(np.maximum(0.0, (cs[win - 1 :] - np.concatenate([[0.0], cs[:-win]])) / win))
    peak = float(np.max(env))
    if peak < 1e-6:
        return [0]
    thresh = max(peak * 0.14, float(np.percentile(env, 65)) * 1.4)
    thresh = min(thresh, peak * 0.45)
    min_gap = int(min_gap_s * SR)
    bursts = []
    i = 0
    while i < n:
        if env[i] >= thresh:
            # Step backward slightly to capture clean attack edge
            onset = i
            back_lim = max(0, i - int(0.03 * SR))
            while onset > back_lim and env[onset - 1] > peak * 0.03:
                onset -= 1
            bursts.append(onset)
            i += min_gap
        else:
            i += max(1, win // 2)
    return bursts or [0]


def make_circular_loop(seg, dur_s, xf_s=2.0, hp=50.0, lp=15000.0, rms=0.11, peak=0.45):
    """Build a click-free circularly crossfaded stereo loop of exact length dur_s."""
    s = trim_active(seg)
    s = s - np.mean(s, axis=0, keepdims=True)
    N = int(round(dur_s * SR))
    K = min(N // 3, int(round(xf_s * SR)))
    while len(s) < N + K:
        # Tile crossfaded copies if source clip is shorter than N + K
        overlap = min(len(s) // 3, K)
        if overlap < 64:
            s = np.concatenate([s, s], axis=0)
        else:
            w = np.linspace(0.0, 0.5 * math.pi, overlap, dtype=np.float32)[:, None]
            head = s[:overlap]
            tail = s[len(s) - overlap :]
            seam = tail * np.cos(w) + head * np.sin(w)
            s = np.concatenate([s[: len(s) - overlap], seam, s[overlap:]], axis=0)
    # Pick an active stretch of length N + K
    start_s = max(0, int(0.4 * SR)) if len(s) > N + K + SR else 0
    s = s[start_s : start_s + N + K]
    s = fft_band(s, hp=hp, lp=lp)
    out = np.empty((N, 2), dtype=np.float32)
    out[K:N] = s[K:N]
    w = np.linspace(0.0, 0.5 * math.pi, K, dtype=np.float32)[:, None]
    out[:K] = np.cos(w) * s[N : N + K] + np.sin(w) * s[:K]
    out = out - np.mean(out, axis=0, keepdims=True)
    cur_rms = float(np.sqrt(np.mean(out ** 2)))
    if cur_rms > 1e-6:
        gain = min(36.0, rms / cur_rms)
        out = np.tanh((out * gain) / peak) * peak
    # Re-match seam sample smoothness after tanh (pointwise preserves circular continuity)
    return out.astype(np.float32)


def main():
    wav_dir, master_dir = sys.argv[1], sys.argv[2]
    os.makedirs(master_dir, exist_ok=True)
    cache = {}

    def get(fid):
        if fid not in cache:
            cache[fid] = read_wav_stereo(os.path.join(wav_dir, f"{fid}.wav"))
        return cache[fid]

    def mono_full(fid):
        return get(fid).mean(axis=1)

    def transient_slice(fid, dur_s, nth=0, pre_s=0.008, hp=0.0, lp=0.0, fi=0.004, fo=0.045, exp_tail=False, peak=0.84, rms=None, min_gap_s=None):
        arr = mono_full(fid)
        gap = min_gap_s if min_gap_s is not None else max(0.18, dur_s * 0.45)
        bursts = find_bursts(arr, min_gap_s=gap)
        idx = bursts[min(nth, len(bursts) - 1)]
        start_s = max(0.0, idx / SR - pre_s)
        seg = slice_audio(arr, start_s, dur_s)
        seg = seg - np.mean(seg)
        seg = fft_band(seg, hp=hp, lp=lp)
        seg = fade_linear_cos(seg, fi, fo, exp_tail=exp_tail)
        return normalize(seg, target_peak=peak, target_rms=rms)

    def span_slice(fid, start_s, dur_s, hp=0.0, lp=0.0, fi=0.006, fo=0.05, exp_tail=False, peak=0.84, rms=None):
        arr = mono_full(fid)
        start_s = min(start_s, max(0.0, len(arr) / SR - dur_s))
        seg = slice_audio(arr, start_s, dur_s)
        seg = seg - np.mean(seg)
        seg = fft_band(seg, hp=hp, lp=lp)
        seg = fade_linear_cos(seg, fi, fo, exp_tail=exp_tail)
        return normalize(seg, target_peak=peak, target_rms=rms)

    def mix_mono(layers, peak=0.85, rms=None, fi=0.003, fo=0.04, exp_tail=False):
        n = max(len(x) for x in layers)
        out = np.zeros(n, dtype=np.float32)
        for x in layers:
            out[: len(x)] += x
        out = fade_linear_cos(out, fi, fo, exp_tail=exp_tail)
        return normalize(out, target_peak=peak, target_rms=rms)

    manifest = []

    def emit(name, data, stereo=False):
        rms = float(np.sqrt(np.mean(data ** 2)))
        peak = float(np.max(np.abs(data)))
        assert rms > 0.015 and peak > 0.22, f"{name} too quiet: rms={rms:.4f}, peak={peak:.4f}"
        out_path = os.path.join(master_dir, f"{name}.wav")
        write_wav(out_path, data, stereo=stereo)
        manifest.append((name, stereo, len(data) / SR))

    # --- 1. Seamless Stereo Canyon Ambience Loops (3) ---
    wf_a = make_circular_loop(get("826443"), 10.0, xf_s=2.0, hp=85, lp=14500, rms=0.11, peak=0.44)
    wf_b = make_circular_loop(get("639299"), 10.0, xf_s=2.0, hp=140, lp=13500, rms=0.08, peak=0.38)
    wf_mix = normalize(wf_a + 0.55 * wf_b, target_peak=0.46, target_rms=0.12)
    emit("waterfallLoop", wf_mix, stereo=True)

    wind_a = make_circular_loop(get("181801"), 11.0, xf_s=2.2, hp=55, lp=4200, rms=0.095, peak=0.40)
    wind_b = make_circular_loop(get("459981"), 11.0, xf_s=2.2, hp=65, lp=3600, rms=0.065, peak=0.32)
    emit("canyonWindLoop", normalize(wind_a + 0.45 * wind_b, target_peak=0.44, target_rms=0.105), stereo=True)

    night_a = make_circular_loop(get("561325"), 11.0, xf_s=2.2, hp=180, lp=13500, rms=0.085, peak=0.40)
    night_b = make_circular_loop(get("637416"), 11.0, xf_s=2.2, hp=240, lp=13000, rms=0.06, peak=0.32)
    emit("canyonNightLoop", normalize(night_a + 0.45 * night_b, target_peak=0.44, target_rms=0.10), stereo=True)

    # --- 2. Weapons, Explosions & Gun Handling ---
    emit("boom", mix_mono([
        transient_slice("336011", 1.35, hp=35, lp=9500, fo=0.22, exp_tail=True),
        0.65 * transient_slice("584171", 1.35, hp=30, lp=7000, fo=0.28, exp_tail=True),
        0.4 * transient_slice("483287", 1.45, hp=28, lp=420, fi=0.015, fo=0.4, exp_tail=True),
    ], rms=0.20))

    emit("rocketLaunch", mix_mono([
        transient_slice("854476", 1.05, hp=45, lp=9000, fo=0.18, exp_tail=True),
        0.65 * transient_slice("774245", 1.05, hp=90, lp=11000, fo=0.22, exp_tail=True),
    ], rms=0.22))

    emit("barrelKick", mix_mono([
        transient_slice("520146", 0.55, hp=55, lp=4800, fo=0.09, exp_tail=True),
        0.45 * transient_slice("520146", 0.90, nth=1, hp=60, lp=3500, fo=0.18),
        0.3 * transient_slice("844507", 0.80, hp=220, lp=5500, fi=0.06, fo=0.16),
    ], rms=0.17))

    emit("barrelBoom", mix_mono([
        transient_slice("66772", 1.15, hp=45, lp=8500, fo=0.18, exp_tail=True),
        0.6 * transient_slice("241601", 1.10, hp=85, lp=9500, fo=0.20, exp_tail=True),
        0.55 * transient_slice("336011", 1.30, hp=35, lp=2200, fo=0.24, exp_tail=True),
        0.45 * transient_slice("844507", 1.15, hp=300, lp=9000, fi=0.02, fo=0.22),
    ], rms=0.20))

    emit("salsaPour", mix_mono([
        transient_slice("844507", 0.95, hp=140, lp=11000, fo=0.16),
        0.7 * transient_slice("137262", 0.95, hp=650, lp=13500, fi=0.02, fo=0.20, exp_tail=True),
    ], rms=0.17))

    emit("gunRack", mix_mono([
        transient_slice("561471", 0.52, hp=180, lp=13000, fo=0.05),
        0.55 * transient_slice("267895", 0.48, hp=260, lp=13500, fo=0.05),
    ], rms=0.19))

    emit("shotgunPump", transient_slice("755495", 0.56, hp=160, lp=13000, fo=0.05, rms=0.20))

    emit("dryFire", mix_mono([
        transient_slice("842748", 0.22, hp=240, lp=13500, fo=0.03),
        0.5 * transient_slice("218319", 0.24, hp=200, lp=12000, fo=0.04),
    ], rms=0.16))

    emit("weaponSwap", mix_mono([
        transient_slice("767308", 0.36, hp=150, lp=10500, fo=0.05),
        0.3 * transient_slice("19290", 0.30, nth=0, hp=350, lp=6500, fo=0.05),
    ], rms=0.16))

    emit("magOut", transient_slice("812532", 0.34, nth=0, hp=180, lp=12500, fo=0.04, rms=0.17, min_gap_s=0.18))
    emit("magIn", mix_mono([
        transient_slice("812532", 0.38, nth=1, hp=140, lp=12500, fo=0.04, min_gap_s=0.18),
        0.5 * transient_slice("711555", 0.30, hp=240, lp=13500, fo=0.04),
    ], rms=0.18))

    emit("shellLoad", transient_slice("728613", 0.32, nth=0, hp=190, lp=12000, fo=0.04, rms=0.17, min_gap_s=0.16))
    emit("tubeLoad", mix_mono([
        transient_slice("676412", 0.52, hp=90, lp=8500, fo=0.07),
        0.45 * transient_slice("561471", 0.42, hp=180, lp=11000, fo=0.06),
    ], rms=0.18))

    emit("casingBrass0", transient_slice("347603", 0.42, hp=600, lp=15000, fo=0.06, exp_tail=True, rms=0.13))
    emit("casingBrass1", transient_slice("205126", 0.44, hp=650, lp=15000, fo=0.06, exp_tail=True, rms=0.13))
    emit("casingShell", transient_slice("620929", 0.46, hp=260, lp=12000, fo=0.07, exp_tail=True, rms=0.14))

    emit("meleeSwing0", transient_slice("19290", 0.32, nth=0, hp=240, lp=8500, fi=0.008, fo=0.06, exp_tail=True, rms=0.17, min_gap_s=0.2))
    emit("meleeSwing1", transient_slice("19290", 0.32, nth=1, hp=340, lp=9500, fi=0.008, fo=0.06, exp_tail=True, rms=0.17, min_gap_s=0.2))
    emit("meleeHit", mix_mono([
        transient_slice("490769", 0.34, hp=55, lp=6500, fo=0.06, exp_tail=True),
        0.4 * transient_slice("504626", 0.30, hp=40, lp=1200, fo=0.08, exp_tail=True),
    ], rms=0.22))

    # --- 3. Cast, Wildlife, Vehicles, Setpieces & World/Movement ---
    emit("nahualHowl", transient_slice("753896", 1.75, hp=110, lp=8200, fi=0.04, fo=0.28, rms=0.19))
    emit("nahualGrowl", mix_mono([
        transient_slice("672732", 0.95, hp=75, lp=7800, fo=0.14, exp_tail=True),
        0.55 * transient_slice("734900", 0.90, hp=65, lp=4200, fo=0.16, exp_tail=True),
    ], rms=0.20))
    emit("lechuzaScreech", mix_mono([
        transient_slice("558214", 1.05, hp=260, lp=12000, fo=0.16, exp_tail=True),
        0.55 * transient_slice("463381", 0.95, hp=110, lp=4600, fo=0.18),
    ], rms=0.18))
    emit("mariachiNote", mix_mono([
        transient_slice("553948", 0.75, hp=120, lp=12000, fo=0.14, exp_tail=True),
        0.55 * transient_slice("636486", 0.68, hp=280, lp=13000, fo=0.14, exp_tail=True),
    ], rms=0.21))
    emit("padreBless", transient_slice("534263", 1.05, hp=240, lp=14500, fi=0.005, fo=0.25, exp_tail=True, rms=0.18))
    emit("aguilaCry", mix_mono([
        transient_slice("437968", 1.05, hp=340, lp=12500, fo=0.15, exp_tail=True),
        0.35 * transient_slice("19290", 0.75, hp=220, lp=4800, fo=0.18),
    ], rms=0.19))
    emit("donaThud", mix_mono([
        transient_slice("504626", 1.05, hp=32, lp=3600, fo=0.22, exp_tail=True),
        0.65 * transient_slice("584891", 0.95, hp=36, lp=2800, fo=0.20, exp_tail=True),
        0.4 * transient_slice("483287", 1.15, hp=28, lp=480, fi=0.015, fo=0.30, exp_tail=True),
    ], rms=0.22))
    emit("plazaBell", transient_slice("569356", 1.55, hp=110, lp=11000, fi=0.005, fo=0.35, exp_tail=True, rms=0.19))

    emit("bufadoraGurgle", mix_mono([
        span_slice("583256", 1.5, 1.85, hp=95, lp=4200, fi=0.08, fo=0.25),
        0.5 * span_slice("412308", 2.0, 1.85, hp=45, lp=1200, fi=0.10, fo=0.30),
    ], rms=0.19))
    emit("bufadoraBlow", mix_mono([
        transient_slice("412308", 2.05, hp=45, lp=9800, fo=0.35, exp_tail=True),
        0.45 * transient_slice("137262", 1.65, hp=480, lp=13500, fi=0.04, fo=0.35, exp_tail=True),
    ], rms=0.21))
    emit("caballosStampede", mix_mono([
        span_slice("574316", 1.0, 2.35, hp=65, lp=7800, fi=0.06, fo=0.35),
        0.65 * span_slice("412308", 4.0, 2.35, hp=65, lp=6500, fi=0.12, fo=0.40),
        0.5 * transient_slice("718503", 1.25, hp=90, lp=9000, fo=0.20),
    ], rms=0.21))
    emit("waterSplash", mix_mono([
        transient_slice("718503", 0.95, hp=95, lp=11000, fo=0.18, exp_tail=True),
        0.55 * transient_slice("505708", 0.90, hp=80, lp=9500, fo=0.18, exp_tail=True),
    ], rms=0.19))

    emit("truckHorn", transient_slice("235363", 0.85, hp=180, lp=9500, fo=0.10, rms=0.22))
    emit("engineRev", mix_mono([
        transient_slice("127980", 0.85, hp=42, lp=4800, fi=0.02, fo=0.16),
        0.45 * transient_slice("651534", 0.85, hp=45, lp=4200, fi=0.02, fo=0.16),
    ], rms=0.22))
    emit("roadkill", mix_mono([
        transient_slice("329516", 0.72, hp=45, lp=7200, fo=0.12, exp_tail=True),
        0.5 * transient_slice("504626", 0.78, hp=36, lp=2400, fo=0.14, exp_tail=True),
    ], rms=0.21))
    emit("streetDogBark", mix_mono([
        transient_slice("277058", 0.34, hp=160, lp=9500, fo=0.06),
        np.concatenate([np.zeros(int(0.28 * SR), dtype=np.float32), transient_slice("749351", 0.44, hp=170, lp=9500, fo=0.08)]),
    ], rms=0.19))
    emit("eloteHorn", transient_slice("468441", 0.65, hp=240, lp=10500, fo=0.09, rms=0.21))

    emit("potBreak0", transient_slice("554367", 0.68, hp=220, lp=14500, fo=0.12, exp_tail=True, rms=0.17))
    emit("potBreak1", transient_slice("708904", 0.65, hp=240, lp=14500, fo=0.12, exp_tail=True, rms=0.17))

    emit("canyonStep0", transient_slice("545511", 0.28, nth=0, hp=80, lp=5400, fo=0.05, exp_tail=True, rms=0.14, min_gap_s=0.26))
    emit("canyonStep1", transient_slice("545511", 0.28, nth=1, hp=80, lp=5400, fo=0.05, exp_tail=True, rms=0.14, min_gap_s=0.26))
    emit("canyonStep2", transient_slice("530589", 0.28, nth=0, hp=75, lp=5800, fo=0.05, exp_tail=True, rms=0.14, min_gap_s=0.26))
    emit("creekStep0", transient_slice("861369", 0.38, nth=0, hp=95, lp=7800, fo=0.07, exp_tail=True, rms=0.15, min_gap_s=0.28))
    emit("creekStep1", transient_slice("861369", 0.38, nth=1, hp=95, lp=7800, fo=0.07, exp_tail=True, rms=0.15, min_gap_s=0.28))
    emit("jumpLand", mix_mono([
        transient_slice("530589", 0.36, nth=1, hp=65, lp=4600, fo=0.08, exp_tail=True, min_gap_s=0.26),
        0.5 * transient_slice("504626", 0.40, hp=38, lp=1400, fo=0.10, exp_tail=True),
        0.25 * transient_slice("767308", 0.32, hp=220, lp=6200, fo=0.06),
    ], rms=0.18))

    with open(os.path.join(master_dir, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Mastered {len(manifest)} El Halo WAV files.")


if __name__ == "__main__":
    main()
