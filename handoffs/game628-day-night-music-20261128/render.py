"""Render an original stereo loop from each score, using synthesized instruments."""
import json
from math import pi, sqrt
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from scipy.io.wavfile import write

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / 'public/games/game628/audio/wutong-day-night'
RATE = 44100
KEYS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# Each row gives harmonic weights, attack time, sustain decay, and release.
INSTRUMENTS = {
    'felt': ((1, .21, .11, .057, .025, .011), .010, .64, .35),
    'nylon': ((1, .28, .045, .086, .022, .011), .008, .32, .22),
    'upright': ((1, .15, .047, .015), .024, .48, .37),
    'soft-keys': ((1, .15, .053, .019), .027, .88, .44),
}


def frequency(name):
    note, accidental, octave = re.fullmatch(r'([A-G])([#b]?)([0-8])', name).groups()
    offset = {'': 0, '#': 1, 'b': -1}[accidental]
    midi = 12 * (int(octave) + 1) + KEYS[note] + offset
    return 440 * 2 ** ((midi - 69) / 12)


def tone(name, hold, instrument, velocity, phase):
    harmonics, attack, decay, release = INSTRUMENTS[instrument]
    f = frequency(name)
    time = np.arange(round((hold + release) * RATE)) / RATE
    note = np.zeros(len(time))
    for harmonic, level in enumerate(harmonics, start=1):
        dispersion = sqrt(1 + .000071 * (harmonic * harmonic - 1))
        pitch = f * harmonic * dispersion
        decay_time = decay / (1 + (harmonic - 1) * .29 + f / 2200)
        component = np.sin(2 * pi * pitch * time + phase * harmonic)
        if instrument in ('felt', 'soft-keys'):
            component = .79 * component + .21 * np.sin(2 * pi * pitch * 1.00092 * time - phase)
        note += level * component * np.exp(-time / decay_time)
    attack_curve = np.sin(np.minimum(time / attack, 1) * pi / 2) ** 2
    tail = np.maximum(0, time - hold) / release
    release_curve = np.cos(np.minimum(tail, 1) * pi / 2) ** 2
    return note * attack_curve * release_curve * velocity


def render(score, night):
    width = score['beatsPerBar']
    seconds_per_beat = 60 / score['bpm']
    size = round(len(score['bars']) * width * seconds_per_beat * RATE)
    audio = np.zeros((size, 2))
    rng = np.random.default_rng(628 if night else 1628)

    def add(name, start, dur, instrument, level, pan):
        shift = rng.uniform(.002, .013)
        sample = round((start * seconds_per_beat + shift) * RATE)
        mono = tone(name, dur * seconds_per_beat, instrument, level, rng.uniform(-.22, .22))
        indices = (sample + np.arange(len(mono))) % size
        position = pi * (1 + pan) / 4
        audio[indices] += mono[:, None] * (np.cos(position), np.sin(position))

    for bar, (root, voicing, melody) in enumerate(score['bars']):
        start = bar * width
        if bar % 8 != 7:
            add(root, start + .03, 1.25 if night else .9, 'upright', .141 if night else .179, -.07)
        add(root, start + (1.80 if night else 2.10), .59, 'upright', .056 if night else .098, -.08)

        pattern = ((.25, 0), (1.11, 1), (1.20, 2), (2.44, 1)) if night else (
            (.44, 0), (.55, 1), (.66, 2), (1.85, 1), (2.70, 0), (3.19, 2)
        )
        for index, (beat, degree) in enumerate(pattern):
            if bar % 8 in (3, 7) and index > 2:
                break
            add(voicing[degree], start + beat, (.75 if night else .55),
                'soft-keys' if night else 'nylon', (.080 if night else .105) * (.80 + .19 * rng.random()),
                .28 if night else .36)

        for index, (beat, name, dur) in enumerate(melody):
            accent = (1.0, .86, .76)[index % 3] * (.95 + .10 * rng.random())
            add(name, start + beat, dur, 'soft-keys' if night else 'felt',
                (.199 if night else .235) * accent, -.24 if night else -.28)

    # Short, dark stereo room reflections. Wrap tails around the loop boundary.
    dry = audio.copy()
    for delay, gain in ((.017, .087), (.035, .061), (.061, .047), (.118, .026), (.191, .017)):
        audio += gain * np.roll(dry[:, ::-1], round(delay * RATE), axis=0)
    audio -= audio.mean(axis=0)
    target_rms = .049 if night else .061
    audio *= min(target_rms / np.sqrt(np.mean(audio ** 2)), .61 / np.max(np.abs(audio)))
    return audio


def export(audio, name):
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=OUTPUT) as scratch:
        wav = Path(scratch) / 'source.wav'
        pcm = np.round(audio * 32767).astype(np.int16)
        write(wav, RATE, pcm)
        for extension, args in [
            ('flac', ['-f', 'flac', '-d', 'flac']),
            ('m4a', ['-f', 'm4af', '-d', 'aac', '-q', '127', '-b', '160000']),
        ]:
            file = Path(scratch) / f'{name}.{extension}'
            subprocess.run(['afconvert', str(wav), str(file), *args], check=True)
            if extension == 'flac':
                decoded = Path(scratch) / 'decoded.wav'
                subprocess.run(['afconvert', str(file), str(decoded), '-f', 'WAVE', '-d', 'LEI16'], check=True)
                from scipy.io.wavfile import read
                rate, restored = read(decoded)
                np.testing.assert_array_equal(restored, pcm)
                assert rate == RATE
            file.replace(OUTPUT / file.name)


def main():
    scores = json.loads((HERE / 'score.json').read_text())
    for name, score in scores.items():
        mix = render(score, night=name == 'night')
        assert np.all(np.isfinite(mix))
        peak_db = 20 * np.log10(np.max(np.abs(mix)))
        rms_db = 20 * np.log10(np.sqrt(np.mean(mix ** 2)))
        seam = np.max(np.abs(mix[0] - mix[-1]))
        assert peak_db < -4 and seam < .004
        export(mix, name)
        print(f'{name}: {len(mix) / RATE:.3f}s · peak {peak_db:.1f} dBFS · RMS {rms_db:.1f} dBFS · seam {seam:.6f}')


if __name__ == '__main__':
    main()
