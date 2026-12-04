"""Render the Game628 activity scores with the existing Wutong sample renderer."""
import importlib.util
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location(
    'wutong_samples', HERE.parent / 'game628-acoustic-music-20261128' / 'render.py'
)
samples = importlib.util.module_from_spec(spec)
spec.loader.exec_module(samples)
samples.OUTPUT = HERE.parents[1] / 'public/games/game628/audio/play-music-20261201'


def arrange(name, score):
    beats = score['beats']
    rng = np.random.default_rng({'card-table': 62831, 'chess-table': 62832, 'fishing-pond': 62833}[name])
    events = []

    def note(instrument, pitch, beat, hold, gain, pan):
        events.append((instrument, samples.midi(pitch), beat + rng.uniform(.003, .017),
                       hold, gain * rng.uniform(.94, 1.06), pan))

    for bar, (root, voicing, melody) in enumerate(score['bars']):
        start = bar * beats
        chord = voicing.split()
        if name == 'card-table':
            note('bass', root, start + .04, .86, .044, -.17)
            for index, offset in enumerate((.69, 1.69, 2.74, 3.36)):
                if index != 3 or bar % 4 == 1:
                    note('guitar', chord[(index + 1) % 4], start + offset, .52, .024, .37)
            if bar % 4 != 3:
                note('bass', root, start + 2.15, .65, .030, -.17)
        elif name == 'chess-table':
            if bar % 4 != 3:
                note('bass', root, start + .06, 1.12, .031, -.16)
            if bar % 4 in (1, 2):
                note('cello', chord[2], start + 1.09, 2.22, .016, .28)
            if bar % 4 == 0:
                note('piano-soft', chord[0], start + 2.16, .86, .021, .11)
        elif bar % 2 == 0:
            note('bass', root, start + .12, 1.78, .023, -.14)
            note('guitar', chord[2], start + 2.11, 1.02, .014, .33)
        elif bar % 4 == 1:
            note('cello', chord[1], start + .92, 2.65, .012, .29)

        melody_gain = {'card-table': .068, 'chess-table': .059, 'fishing-pond': .052}[name]
        for step, token in enumerate(melody.split()):
            offset, pitch, length = token.split(':')
            note('piano-soft', pitch, start + float(offset), float(length),
                 melody_gain * (1 if step == 0 else .86), -.18)

    # Hold three piano voices. The remaining chord tone can enter as a single note.
    voicings = []
    for _, voicing, _ in score['bars']:
        bottom, middle, _, top = voicing.split()
        voicings.append(' '.join((bottom, middle, top)))
    events.extend(samples.connected_harmony(score, voicings))
    return events


def main():
    samples.CACHE.mkdir(parents=True, exist_ok=True)
    samples.OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, score in json.loads((HERE / 'score.json').read_text()).items():
        sound = samples.mix_loop(score, arrange(name, score))
        assert np.all(np.isfinite(sound))
        peak = np.max(np.abs(sound))
        seam = np.max(np.abs(sound[0] - sound[-1]))
        assert 0 < peak <= .391 and seam < .004
        samples.export(name, sound)
        rms = 20 * np.log10(np.sqrt(np.mean(sound ** 2)))
        print(f"{score['title']} | {len(sound) / samples.RATE:.2f}s | "
              f"{rms:.1f} dBFS RMS | peak {20 * np.log10(peak):.1f} dBFS | seam {seam:.6f}",
              flush=True)


if __name__ == '__main__':
    main()
