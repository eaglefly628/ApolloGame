"""Render short cues, weather stems, item effects and a timed phone audition."""
import importlib.util
import json
from pathlib import Path
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
AUDIO = HERE.parents[1] / 'public/games/game628/audio'
OUT = AUDIO / 'activity-20261201'
sys.dont_write_bytecode = True


def load(folder, name):
    spec = importlib.util.spec_from_file_location(name, HERE.parent / folder / 'render.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sys.path.insert(0, str(HERE.parent / 'game628-audio-20261126'))
studio = load('game628-audio-20261126', 'activity_studio')
samples = load('game628-acoustic-music-20261128', 'activity_samples')
RATE = samples.RATE


def music(score):
    events = []

    def add(part, pitch, beat, length, gain, pan):
        events.append((part, samples.midi(pitch), beat, length, gain, pan))

    for index, (root, chord, melody) in enumerate(score['bars']):
        start = index * score['beats']
        active_bar = score['loop'] or bool(melody)
        tones = chord.split()
        lively = score['instrument'] == 'guitar'
        if active_bar and (lively or index % 2 == 0):
            add('bass', root, start + .058, 1.15 if lively else 1.55, .028 if lively else .020, -.14)
        if active_bar and lively:
            for i, offset in enumerate((.82, 1.58, 2.77)):
                add('guitar', tones[i], start + offset, .61, (.018 if score['time'] == 'day' else .013), .29)
        if active_bar and not lively and index % 3 != 2:
            add('cello', tones[1], start + .65, 2.38, .0125, .28)
        for i, event in enumerate(melody.split()):
            offset, pitch, length = event.split(':')
            add('piano-soft', pitch, start + float(offset) + (.008 if i % 2 else 0),
                float(length), .060 if i == 0 else .051, -.13)

    voicings = [bar[1] if score['loop'] or i < len(score['bars']) - 1 else ''
                for i, bar in enumerate(score['bars'])]
    events.extend(samples.connected_harmony(score, voicings))
    result = samples.mix_loop(score, events)
    if not score['loop']:
        result[:4410] *= np.linspace(0, 1, 4410)[:, None]
        tail = int(RATE * 1.9)
        result[-tail:] *= (np.cos(np.linspace(0, np.pi / 2, tail)) ** 2)[:, None]
        # Leave a short silent tail for mobile decoders and scene transitions.
        result[-128:] = 0
    return result


def weather(key):
    rng = np.random.default_rng({'clear': 62901, 'drizzle': 62902, 'heavy-snow': 62903}[key])
    frames = RATE * 24
    time = np.arange(frames) / RATE
    mix = np.zeros((frames, 2))
    texture = {'clear': (180, 1550, .048), 'drizzle': (285, 3200, .066),
               'heavy-snow': (95, 810, .075)}
    lo, hi, gain = texture[key]
    for ch, phase in enumerate((0, 1.1)):
        swell = .73 + .16 * np.sin(2 * np.pi * time / 12 + phase) + .10 * np.sin(2 * np.pi * time / 8)
        mix[:, ch] = studio.band_noise(frames, rng, lo, hi) * swell * gain
    if key == 'drizzle':
        for _ in range(104):
            length = int(RATE * rng.uniform(.028, .070))
            drop = studio.band_noise(length, rng, 850, 4000) * studio.envelope(length, .008, .055)
            at = rng.integers(frames)
            mix[(at + np.arange(length)) % frames] += studio.stereo(drop, rng.uniform(-.88, .88)) * rng.uniform(.025, .064)
    elif key == 'clear':
        chirp = studio.sfx_audio(studio.EFFECTS['street.bird'][1]).mean(axis=1)
        for at, pan in ((3.8, -.49), (14.2, .53)):
            mix[(round(at * RATE) + np.arange(len(chirp))) % frames] += studio.stereo(chirp, pan) * .20
    else:
        for ch in (0, 1):
            mix[:, ch] += studio.band_noise(frames, rng, 65, 315) * (.012 + .011 * np.sin(2 * np.pi * time / 12 + ch))
    # Cross the sample boundary well below the music level while keeping a continuous bed.
    bridge = np.linspace(0, 1, 96)[:, None]
    edge = (mix[0] + mix[-1]) / 2
    mix[:96] = edge * (1 - bridge) + mix[:96] * bridge
    mix[-96:] = mix[-96:] * (1 - bridge) + edge * bridge
    return mix


def one_effect(spec):
    return studio.sfx_audio(spec)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'effects').mkdir(exist_ok=True)
    samples.CACHE.mkdir(parents=True, exist_ok=True)
    samples.OUTPUT = OUT
    cues = json.loads((HERE / 'cues.json').read_text())
    effects = json.loads((HERE / 'effects.json').read_text())
    beds = {id: weather(id) for id in ('clear', 'drizzle', 'heavy-snow')}
    for key, bed in beds.items():
        studio.export(OUT / f'{key}-ambience.flac', bed)

    chapters = []
    clips = []
    duration = 0

    def chapter(id, label, audio):
        nonlocal duration
        chapters.append({'id': id, 'title': label, 'startSeconds': round(duration / RATE, 3)})
        clip = np.concatenate((audio, np.zeros((round(.40 * RATE), 2))))
        duration += len(clip)
        clips.append(clip)

    for key, cue in cues.items():
        audio = music(cue)
        seam = np.max(np.abs(audio[0] - audio[-1]))
        assert np.isfinite(audio).all() and 15 <= len(audio) / RATE <= 40 and seam < .004
        samples.export(key, audio)
        take = audio.copy() if not cue['loop'] else audio[:RATE * 17].copy()
        if key in beds:
            take += beds[key][:len(take)] * .42
        if cue['loop']:
            take[-RATE // 2:] *= np.linspace(1, 0, RATE // 2)[:, None]
        chapter(key, cue['title'], take)
        print(f"{key}: {len(audio) / RATE:.2f}s, seam={seam:.6f}", flush=True)

    examples = {
        'UI / 背包': ['ui.confirm', 'ui.disabled', 'ui.backpack-open', 'ui.backpack-close'],
        '门与脚步': ['door.open', 'footstep.stone.1', 'footstep.wood.1', 'footstep.snow.1', 'movement.run-start', 'door.close'],
        '店铺与交易': ['shop.door-bell', 'tea.cup-set', 'tea.pour', 'tea.straw', 'shop.checkout', 'shop.no-funds'],
        '公交与钓鱼': ['bus.arrive', 'bus.door-open', 'bus.stop-request', 'fishing.cast', 'fishing.bite', 'fishing.catch'],
        '棋与牌': ['resident.chess-piece', 'table.card-deal', 'table.chip', 'table.tile', 'table.end'],
    }
    for id, spec in effects.items():
        studio.export(OUT / 'effects' / f'{id}.flac', one_effect(spec))
    for group, ids in examples.items():
        parts = [one_effect(effects[id] if id in effects else studio.EFFECTS[id][1]) for id in ids]
        gap = np.zeros((RATE // 3, 2))
        chapter('effects', group, np.concatenate([np.concatenate((part, gap)) for part in parts]))
    readings = json.loads((HERE / 'voices-source.json').read_text())
    voice_dir = OUT / 'voices'
    voice_dir.mkdir(exist_ok=True)
    voices = {}
    for name, (role, reading) in readings.items():
        voice = studio.voice_line(role, reading)
        voices[name] = voice
        studio.export(voice_dir / f"{name.replace('/', '-')}.flac", studio.sfx_audio(voice, 'voice'))
    (OUT / 'voices.json').write_text(json.dumps(voices, ensure_ascii=False, indent=2) + '\n')
    chapter('npc', '梧桐街 NPC 抽象音节', np.concatenate((
        studio.sfx_audio(voices['bakery-talk/line-0'], 'voice'), np.zeros((RATE // 4, 2)),
        studio.sfx_audio(voices['cafe-talk/line-0'], 'voice'),
    )))
    reel = np.concatenate(clips)
    studio.export(OUT / 'wutong-activity-reel.m4a', studio.master(reel, .78))
    (OUT / 'chapters.json').write_text(json.dumps(chapters, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
