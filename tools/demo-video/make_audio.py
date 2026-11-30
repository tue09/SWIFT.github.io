"""Synthesize the soundtrack for the SWIFT demo video (original, procedurally generated).

    python3 make_audio.py out.wav

Music: calm D-major progression (pad + plucked arpeggio + soft bass + light shaker).
Sound design: cues locked to the animation timeline in demo.html. Weight reveals are
sonified: each token's chime is pitched by its importance weight ω (higher ω → higher note).
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
DUR = 95.0
N = int(SR * DUR)
rng = np.random.default_rng(7)

def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)

def t_axis(n):
    return np.arange(n) / SR

def add(bus, start, sig, pan=0.0):
    i = int(start * SR)
    if i >= N:
        return
    j = min(N, i + len(sig))
    sig = sig[: j - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    bus[0, i:j] += sig * l * 1.4142
    bus[1, i:j] += sig * r * 1.4142

def env_adsr(n, a, d, s, r):
    """Attack / decay / sustain / release envelope; every segment is clamped to the note length."""
    e = np.ones(n) * s
    na = min(int(a * SR), n)
    e[:na] = np.linspace(0, 1, na, endpoint=False)
    nd = min(int(d * SR), n - na)
    if nd > 0:
        e[na:na + nd] = np.linspace(1, s, nd)
    nr = min(int(r * SR), n)
    if nr > 0:
        e[n - nr:] *= np.linspace(1, 0, nr)
    return e

def lowpass(x, fc, order=2):
    return sosfilt(butter(order, fc, "low", fs=SR, output="sos"), x)

def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)

# ------------------------------------------------------------------ instruments
def pad_note(f, dur, amp):
    n = int(dur * SR); t = t_axis(n)
    sig = np.zeros(n)
    for det in (-7, 0, 6):                      # cents: slow chorus
        ff = f * 2 ** (det / 1200)
        ph = rng.uniform(0, 2 * np.pi)
        sig += np.sin(2 * np.pi * ff * t + ph) + 0.28 * np.sin(4 * np.pi * ff * t + ph) + 0.08 * np.sin(6 * np.pi * ff * t)
    sig *= (1 + 0.06 * np.sin(2 * np.pi * 0.23 * t + rng.uniform(0, 6)))  # gentle swell
    return lowpass(sig / 3.4, 1800) * env_adsr(n, 1.6, 0.0, 1.0, 1.8) * amp

def pluck(f, amp, dur=1.1, bright=1.0):
    n = int(dur * SR); t = t_axis(n)
    sig = np.zeros(n)
    for k in range(1, 7):
        sig += (1 / k ** 1.3) * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3.0 + k * 2.2 / bright))
    a = np.minimum(1, t / 0.004)
    return sig * a * amp / 1.8

def bell(f, amp, dur=2.2):
    n = int(dur * SR); t = t_axis(n)
    sig = (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2) + 0.45 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 4.0)
           + 0.22 * np.sin(2 * np.pi * f * 5.40 * t) * np.exp(-t * 7.0) + 0.12 * np.sin(2 * np.pi * f * 8.93 * t) * np.exp(-t * 11))
    return sig * np.minimum(1, t / 0.002) * amp

def bass_note(f, dur, amp):
    n = int(dur * SR); t = t_axis(n)
    sig = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return lowpass(sig, 400) * env_adsr(n, 0.35, 0.4, 0.75, 0.9) * amp

def pop(amp, f0=1900, f1=1250, dur=0.06):
    n = int(dur * SR); t = t_axis(n)
    f = np.linspace(f0, f1, n)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 70) * amp

def whoosh(amp, dur=0.9, up=True):
    n = int(dur * SR); t = t_axis(n)
    noise = rng.standard_normal(n)
    out = np.zeros(n); seg = 2400
    for s0 in range(0, n, seg):
        frac = s0 / n
        fc = 350 * (9 ** (frac if up else 1 - frac))
        out[s0:s0 + seg] = bandpass(noise[s0:s0 + seg + 0], fc * 0.6, min(fc * 1.8, SR / 2 - 100), 1)
    shape = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    return lowpass(out, 6000) * shape * amp

def shaker(amp):
    n = int(0.07 * SR); t = t_axis(n)
    return sosfilt(butter(2, 6000, "high", fs=SR, output="sos"), rng.standard_normal(n)) * np.exp(-t * 55) * amp

# ------------------------------------------------------------------ score
music = np.zeros((2, N)); verb_send = np.zeros((2, N)); sfx = np.zeros((2, N))

BPM = 80.0; BEAT = 60 / BPM; BAR = 4 * BEAT; CH = 2 * BAR   # chord every 2 bars = 6 s
CHORDS = [  # D major: Dmaj9 – Bm9 – Gmaj7(9) – Asus2
    ([50, 57, 61, 64, 66], 38, [62, 66, 69, 73, 76, 73, 69, 66]),
    ([47, 54, 57, 61, 62], 35, [59, 62, 66, 69, 73, 69, 66, 62]),
    ([43, 50, 54, 57, 59], 31, [55, 59, 62, 66, 69, 66, 62, 59]),
    ([45, 52, 57, 59, 64], 33, [57, 61, 64, 69, 71, 69, 64, 61]),
]
n_chords = int(np.ceil(89.0 / CH))
for c in range(n_chords):
    t0 = c * CH
    notes, root, arp = CHORDS[c % 4]
    for m in notes:
        add(music, t0, pad_note(midi(m), CH + 1.8, 0.055), pan=rng.uniform(-0.4, 0.4))
        add(verb_send, t0, pad_note(midi(m), CH + 1.8, 0.03))
    if t0 >= 5.5:
        for b in range(int(CH / BEAT)):
            add(music, t0 + b * BEAT, bass_note(midi(root), BEAT * 0.95, 0.09 if b % 2 == 0 else 0.05))
    if 5.5 <= t0 < 88:
        dens = 0.55 if 36 <= t0 < 64 else 1.0          # lighter during the tokenizer walkthrough
        for k in range(int(CH / (BEAT / 2))):
            m = arp[k % len(arp)]
            p = pluck(midi(m), 0.045 * dens, dur=1.0)
            add(music, t0 + k * BEAT / 2, p, pan=0.35 * np.sin(k))
            add(verb_send, t0 + k * BEAT / 2, p * 0.6)
    if 19 <= t0 < 76:
        for k in range(int(CH / (BEAT / 2))):
            add(music, t0 + k * BEAT / 2 + BEAT / 4, shaker(0.018 if k % 2 else 0.01), pan=0.25)

# ending: Dmaj9 bloom + low D
for m in [38, 50, 57, 61, 64, 66, 69]:
    add(music, 88.8, pad_note(midi(m), 6.2, 0.06), pan=rng.uniform(-0.5, 0.5))
    add(verb_send, 88.8, pad_note(midi(m), 6.2, 0.04))

# ------------------------------------------------------------------ sound design (timeline from demo.html)
PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83]          # D major pentatonic, D4 upwards
def weight_note(w, wmin=0.6065, wmax=4.4817, lo=0, hi=8):
    s = (np.log(w) - np.log(wmin)) / (np.log(wmax) - np.log(wmin))
    return midi(PENTA[int(round(lo + s * (hi - lo)))])

clampx = lambda x: min(max(x, -0.5), 1.5)
D = lambda x: np.exp(clampx(x))
WA = [-2.1, -0.3, -0.6, -0.7, -1.2, -2.4, -1.0, -1.6, -1.5]
WB = [-3.0, -1.3, -0.5, -0.8, -2.6, -1.9, -1.1, -3.2, -3.0]
WW = [D(a - b) for a, b in zip(WA, WB)]
SW = [2.46, 0.61, 2.72, 0.90, 1.11, 4.06, 0.61, 1.11, 4.48, 3.60]
REJW = [1.2, 1.0, 0.8, 1.6, 2.4, 0.9, 0.7, 2.1]

def cue(t, sig, pan=0.0, verb=0.5):
    add(sfx, t, sig, pan); add(verb_send, t, sig * verb, pan)

# title: shimmer + weights reveal on the strip
cue(0.4, bell(midi(74), 0.10), 0.0, 0.9)
for i, w in enumerate(WW):
    cue(2.85 + i * 0.13, bell(weight_note(w), 0.055, 1.6), -0.6 + i * 0.15)

# scene transitions
for t in (5.8, 18.8, 35.8, 63.8, 75.8, 88.7):
    cue(t, whoosh(0.10), 0.0, 0.35)

# chips appearing (soft pops)
for i in range(9): cue(7.0 + i * 0.12, pop(0.05), -0.5 + i * 0.1, 0.2)
for i in range(8): cue(8.8 + i * 0.12, pop(0.045, 1500, 1000), -0.5 + i * 0.12, 0.2)
for i in range(9): cue(19.4 + i * 0.10, pop(0.04), -0.5 + i * 0.1, 0.2)
for i in range(10): cue(37.4 + i * 0.14, pop(0.045, 1700, 1150), -0.6 + i * 0.12, 0.2)
for i in range(10): cue(39.2 + i * 0.14, pop(0.045, 1300, 900), -0.6 + i * 0.12, 0.2)
for i in range(9): cue(42.8 + i * 0.10, pluck(midi(74 + [0, 2, 4, 7, 9][i % 5]), 0.05, 0.7), -0.5 + i * 0.12, 0.6)

# scene 1: uniform bars "thud", then the callouts
cue(12.8, bell(midi(57), 0.05, 1.4), 0, 0.6)
cue(14.6, pluck(midi(69), 0.06), -0.3, 0.6); cue(15.0, pluck(midi(73), 0.06), 0.3, 0.6)

# scene 2: bars rise, then ω values (sonified)
for i in range(9): cue(20.6 + i * 0.12, pop(0.03, 900, 1300, 0.08), -0.5 + i * 0.12, 0.2)
cue(25.6, bell(midi(69), 0.06), 0.2, 0.8)                   # formula appears
for i, w in enumerate(WW): cue(28.3 + i * 0.16, bell(weight_note(w), 0.075, 1.8), -0.6 + i * 0.15, 0.7)

# scene 3: walkthrough focus chimes + computed weights
for t, si in ((49.0, 0), (51.4, 1), (53.4, 2), (55.4, 9)):
    cue(t, pluck(midi(81), 0.05, 0.8), 0.2, 0.6)
    cue(t + 0.9, bell(weight_note(SW[si]), 0.085, 1.8), 0.0, 0.7)
for i, w in enumerate(SW):
    if i in (0, 1, 2, 9): continue
    cue(58.8 + i * 0.12, bell(weight_note(w), 0.06, 1.6), -0.6 + i * 0.12, 0.7)
cue(59.4, bell(midi(78), 0.05), 0.4, 0.8)

# scene 4: arrows grow (up = rising, down = lower octave), loop iterations
for i, w in enumerate(WW): cue(65.4 + i * 0.1, pluck(weight_note(w), 0.04, 0.6), -0.5 + i * 0.12, 0.4)
for i, w in enumerate(REJW): cue(66.2 + i * 0.1, pluck(weight_note(w) / 2, 0.04, 0.6), -0.5 + i * 0.13, 0.4)
for k in range(4):
    cue(71.6 + k * 1.1, bell(midi([62, 66, 69, 74][k]), 0.075), 0.0, 0.8)
    for q in range(1, 4): cue(71.6 + k * 1.1 + q * 0.275, pop(0.025, 2400, 1800, 0.04), -0.3 + q * 0.2, 0.2)

# scene 5: dots slide in (rising swell), then the three stats
cue(76.9, whoosh(0.07, 1.6, up=True), 0.0, 0.4)
for k, m in enumerate([62, 66, 69, 74, 78]): cue(77.0 + k * 0.32, pluck(midi(m), 0.045, 0.8), -0.4 + k * 0.2, 0.5)
for k, m in enumerate([74, 78, 81]): cue(79.0 + k * 1.3, bell(midi(m), 0.085), [-0.3, 0, 0.3][k], 0.8)

# end card
cue(89.0, bell(midi(74), 0.09, 3.0), -0.2, 1.0); cue(89.25, bell(midi(81), 0.06, 3.0), 0.2, 1.0)

# ------------------------------------------------------------------ reverb + mix
ir_n = int(2.4 * SR); ti = t_axis(ir_n)
ir = [rng.standard_normal(ir_n) * np.exp(-ti / 0.55) for _ in range(2)]
for ch in range(2):
    ir[ch][: int(0.012 * SR)] = 0
    ir[ch] = lowpass(ir[ch], 5000) / np.sqrt(np.sum(ir[ch] ** 2))
wet = np.stack([fftconvolve(verb_send[ch], ir[ch])[:N] for ch in range(2)])

mix = 1.0 * music + 0.9 * sfx + 0.55 * wet
fade = np.ones(N)
fi, fo = int(0.6 * SR), int(3.2 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
mix *= fade
mix = mix / (np.max(np.abs(mix)) + 1e-9) * 0.95
mix = np.tanh(1.1 * mix) / np.tanh(1.1)          # very light soft-clip on peaks only
mix *= 10 ** (-1.5 / 20) / np.max(np.abs(mix))    # peak −1.5 dBFS
out = sys.argv[1] if len(sys.argv) > 1 else "swift_demo_audio.wav"
wavfile.write(out, SR, (mix.T * 32767).astype(np.int16))
rms = 20 * np.log10(np.sqrt(np.mean(mix ** 2)) + 1e-12)
print(f"wrote {out}  ({DUR:.0f}s, {SR} Hz stereo, RMS {rms:.1f} dBFS)")
