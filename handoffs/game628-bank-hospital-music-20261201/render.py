"""Render two Game628 acoustic loop masters with the existing Wutong renderer."""
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / 'public/games/game628/audio/bank-hospital-20261201'
sys.dont_write_bytecode = True


def main():
    renderer = HERE.parent / 'game628-acoustic-music-20261128' / 'render.py'
    spec = importlib.util.spec_from_file_location('wutong_acoustic', renderer)
    samples = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(samples)
    samples.CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    samples.OUTPUT = OUTPUT

    for name, score in json.loads((HERE / 'score.json').read_text()).items():
        events = samples.arrange(score, connected=True)
        voicings = [bar[1] for bar in score['bars']]
        events.extend(samples.connected_harmony(score, voicings))
        sound = samples.mix_loop(score, events)
        sound *= {'bank': .90, 'hospital': .80}[name]
        peak = float(np.max(np.abs(sound)))
        seam = float(np.max(np.abs(sound[-1] - sound[0])))
        assert np.isfinite(sound).all() and 0 < peak < .4 and seam < .004
        samples.export(name, sound)
        print(f"{score['title']} · {len(sound) / samples.RATE:.2f}s · loop delta={seam:.6f}", flush=True)


if __name__ == '__main__':
    main()
