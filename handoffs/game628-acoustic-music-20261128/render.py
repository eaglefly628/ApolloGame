"""Render the Wutong chamber arrangements from single-note acoustic recordings."""
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote
from urllib.request import urlopen
import argparse
import json
import math
import re
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / 'public/games/game628/audio/wutong-acoustic'
CACHE = Path.home() / 'Library/Caches/game628-wutong-acoustic'
RATE = 44100
KEYS = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
PIANO = 'sfzinstruments/SalamanderGrandPiano/3382bf9496bba2486f5ab0de55a264d1dfc38404'
VSCO = 'sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e'


def midi(name):
    note, accidental, octave = re.fullmatch(r'([A-G])([#b]?)(-?[0-8])', name).groups()
    return 12 * (int(octave) + 1) + KEYS[note] + {'b': -1, '': 0, '#': 1}[accidental]


def raw(revision, path):
    return f'https://raw.githubusercontent.com/{revision}/{quote(path, safe="/")}'


def bank(revision, paths):
    return [(midi(key), raw(revision, path)) for key, path in paths]


piano_keys = ('D#2', 'F#2', 'A2', 'C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4',
              'A4', 'C5', 'D#5', 'F#5', 'A5')
BASS_ROOT = 'Strings/Solo Contrabass/Pizz'
CELLO_ROOT = 'Strings/Cello Section/susvib'
BANK = {
    'piano-soft': bank(PIANO, [(key, f'Samples/{key}v4.flac') for key in piano_keys]),
    'piano': bank(PIANO, [(key, f'Samples/{key}v6.flac') for key in piano_keys]),
    'bass': bank(VSCO, [(key, f'{BASS_ROOT}/BKCtbss_Pizz_{key}_v1_rr1.wav')
                        for key in ('A1', 'C#2', 'B2', 'D1', 'E1', 'C1')]),
    'cello': bank(VSCO, [(key, f'{CELLO_ROOT}/susvib_{key}_v1_1.wav')
                         for key in ('A2', 'C3', 'E3', 'G3', 'B3', 'D4')]),
}
GUITAR_SOURCES = HERE / 'guitar-sources.json'
if GUITAR_SOURCES.exists():
    guitar = json.loads(GUITAR_SOURCES.read_text())
    BANK['guitar'] = bank(guitar['revision'], guitar['paths'])


def source(instrument, pitch):
    return min(BANK[instrument], key=lambda row: abs(pitch - row[0]))


def download(url):
    suffix = url.rsplit('.', 1)[-1]
    target = CACHE / (sha256(url.encode()).hexdigest() + '.' + suffix)
    if target.exists():
        return target
    for attempt in range(3):
        try:
            with urlopen(url, timeout=22) as response:
                sample = response.read()
            expected = b'fLaC' if suffix == 'flac' else b'RIFF'
            if not sample.startswith(expected):
                raise ValueError(f'Unexpected sample container: {url}')
            with TemporaryDirectory(dir=CACHE) as temp:
                tmp = Path(temp) / target.name
                tmp.write_bytes(sample)
                tmp.replace(target)
            return target
        except OSError:
            if attempt == 2:
                raise


@lru_cache(maxsize=None)
def read_sample(url, instrument):
    sample = download(url)
    with TemporaryDirectory() as temp:
        wav = Path(temp) / 'sample.wav'
        if sample.suffix == '.flac':
            subprocess.run(['afconvert', str(sample), str(wav), '-f', 'WAVE', '-d', 'LEI24'], check=True)
        else:
            wav = sample
        import warnings
        with warnings.catch_warnings():
            warnings.filterwarnings('ignore', category=wavfile.WavFileWarning, message='Chunk .*')
            rate, data = wavfile.read(wav)
    if np.issubdtype(data.dtype, np.integer):
        data = data.astype(np.float64) / (np.iinfo(data.dtype).max + 1)
    else:
        data = data.astype(np.float64)
    data = data.reshape(len(data), -1)
    data -= data.mean(axis=0)
    peak = np.max(np.abs(data), axis=1)
    threshold = np.max(peak) * (.025 if instrument == 'cello' else .018)
    onset = np.flatnonzero(peak > threshold)[0]
    data = data[max(0, onset - round(rate * .009)):]
    cutoff = {'piano': 4800, 'piano-soft': 3800, 'guitar': 3900, 'cello': 2300, 'bass': 1100}[instrument]
    data = sosfilt(butter(2, cutoff, fs=rate, output='sos'), data, axis=0)
    rms = np.sqrt(np.mean(data[:round(rate * .48)] ** 2))
    return rate, data / max(.002, rms)


def arrange(score, connected=False):
    beats = score['beats']
    mode = score['arrangement']
    day = score['time'] == 'day'
    events = []
    rng = np.random.default_rng({'guitar': 628, 'walk': 1268, 'cello': 2628, 'trio': 3628}[mode])

    def put(instrument, pitch, beat, duration, gain, pan):
        events.append((instrument, pitch, beat + rng.uniform(.004, .022), duration * rng.uniform(.97, 1.03),
                       gain * rng.uniform(.91, 1.09), pan))

    for bar, (root, chord, melody) in enumerate(score['bars']):
        start = bar * beats
        low = midi(root)
        notes = [midi(note) for note in chord.split()]
        if day or bar % 4 != 3:
            put('bass', low, start + .12, 1.25 if day else 1.45, .042 if day else .028, -.12)
        if day and bar % 4 != 3:
            fifth = low + (7 if low < midi('G2') else -5)
            put('bass', fifth, start + (3.19 if beats == 6 else 2.14), .70, .027, -.12)

        # Lower keys spell out the chord before the right hand finishes the phrase.
        if mode == 'guitar':
            positions = ((.35, .75, .022), (1.06, .49, .022), (2.68, .81, .023))
        elif mode == 'walk':
            positions = ((.27, 1.06, .027), (1.45, .78, .026), (3.22, 1.38, .028))
        elif mode == 'cello':
            positions = ((.32, 1.31, .021), (1.20, 1.62, .019), (2.41, .86, .017))
        else:
            positions = ((.28, .88, .024), (.77, 1.16, .019), (1.51, 1.00, .018))
        motion_gain = (.78 if mode == 'guitar' else .52) if connected else 1
        for index, (offset, length, gain) in enumerate(positions):
            put('piano-soft', notes[index], start + offset, length, gain * motion_gain, .12)

        if mode in ('guitar', 'trio') and (bar % 4 != 3 or mode == 'guitar'):
            pickup = (1.14, 1.25, 1.41) if day else (1.12, 1.28, 1.54)
            for offset, pitch in zip(pickup, notes):
                put('guitar', pitch, start + offset, .86 if day else .99, .021 if day else .014, .35)
            if day and bar % 4 in (0, 2):
                put('guitar', notes[1], start + 3.17, .51, .018, .32)

        if mode in ('walk', 'cello', 'trio') and (bar % 4 in (0, 1, 2) if mode == 'cello' else bar % 4 == 2):
            note = notes[1] - 12 if notes[1] >= midi('C4') else notes[1]
            put('cello', note, start + (.79 if day else .63), 2.08 if beats >= 4 else 1.54,
                .014 if day else .016, .28)

        for index, token in enumerate(melody.split()):
            offset, note, duration = token.split(':')
            stretch = (1.07, 1.00, .96)[index % 3]
            instrument = 'piano' if day and (index == 0 or bar % 4 == 2) else 'piano-soft'
            velocity = (.070 if day else .058) * (1 if index == 0 else .87)
            put(instrument, midi(note), start + float(offset), float(duration) * stretch, velocity, -.19)
    return events



def connected_harmony(score, rows):
    if len(rows) != len(score['bars']):
        raise ValueError('The piano voicings must cover the whole score')
    beats = score['beats']
    day = score['time'] == 'day'
    events = []
    held = {}
    for bar, row in enumerate([*rows, '']):
        chord = [midi(note) for note in row.split()]
        downbeat = bar * beats
        for pitch, (start, gain, pan) in list(held.items()):
            if pitch not in chord or downbeat - start > 1.8 * beats:
                # Damp the outgoing keys ahead of the change so only their tail overlaps.
                hold = downbeat + (.07 if not row else -.15) - start
                events.append(('piano-soft', pitch, start, hold, gain, pan))
                del held[pitch]
        for index, pitch in enumerate(chord):
            if pitch in held:
                continue
            spacing = .038 if day else .061
            onset = downbeat + .064 + spacing * index
            gain = (.029 if day else .026) * (1.0, .83, .71)[index]
            held[pitch] = (onset, gain, -.12 + index * .14)
    return events


def mix_loop(score, events):
    sec = 60 / score['bpm']
    frames = round(len(score['bars']) * score['beats'] * sec * RATE)
    sound = np.zeros((frames, 2))
    for instrument, pitch, beat, duration, gain, pan in events:
        root, url = source(instrument, pitch)
        source_rate, take = read_sample(url, instrument)
        step = source_rate / RATE * 2 ** ((pitch - root) / 12)
        release = {'piano': .31, 'piano-soft': .37, 'guitar': .21, 'cello': .32, 'bass': .23}[instrument]
        count = min(round((duration * sec + release) * RATE), int((len(take) - 1) / step))
        offsets = np.arange(count)
        time = offsets / RATE
        positions = offsets * step
        center = np.arange(len(take))
        mono = take.mean(axis=1)
        note = np.interp(positions, center, mono)
        attack = .036 if instrument == 'cello' else .0035
        edge = min(release, .08) if count < (duration * sec + release) * RATE - 2 else release
        volume = np.sin(np.minimum(time / attack, 1) * np.pi / 2) ** 2
        fade = np.clip((time[-1] - time) / edge, 0, 1)
        volume *= np.sin(fade * np.pi / 2) ** 2
        theta = (pan + 1) * np.pi / 4
        stereo = note[:, None] * [math.cos(theta), math.sin(theta)]
        if take.shape[1] == 2:
            side = np.interp(positions, center, (take[:, 0] - take[:, 1]) * .20)
            stereo += side[:, None] * [1, -1]
        indices = (round(beat * sec * RATE) + offsets) % frames
        sound[indices] += (gain * volume)[:, None] * stereo
    room = sosfilt(butter(2, 2300, fs=RATE, output='sos'), sound, axis=0)
    for delay, gain in ((.019, .063), (.041, .047), (.076, .029), (.129, .020)):
        sound += np.roll(room[:, ::-1], round(delay * RATE), axis=0) * gain
    sound -= sound.mean(axis=0)
    rms = .057 if score['time'] == 'day' else .046
    return sound * min(rms / np.sqrt(np.mean(sound ** 2)), .39 / np.max(np.abs(sound)))


def export(name, audio):
    with TemporaryDirectory(dir=OUTPUT) as scratch:
        folder = Path(scratch)
        wav = folder / 'source.wav'
        pcm = np.round(audio * 32767).astype(np.int16)
        wavfile.write(wav, RATE, pcm)
        for ext, options in (
            ('flac', ['-f', 'flac', '-d', 'flac']),
            ('m4a', ['-f', 'm4af', '-d', 'aac', '-b', '160000', '-q', '127']),
        ):
            file = folder / f'{name}.{ext}'
            subprocess.run(['afconvert', str(wav), str(file), *options], check=True)
            if ext == 'flac':
                decoded = folder / 'check.wav'
                subprocess.run(['afconvert', str(file), str(decoded), '-f', 'WAVE', '-d', 'LEI16'], check=True)
                import warnings
                with warnings.catch_warnings():
                    warnings.filterwarnings('ignore', category=wavfile.WavFileWarning, message='Chunk .*')
                    decoded_rate, restored = wavfile.read(decoded)
                assert decoded_rate == RATE
                np.testing.assert_array_equal(restored, pcm)
            file.replace(OUTPUT / file.name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--connected-harmony', action='store_true')
    connected = parser.parse_args().connected_harmony
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    scores = json.loads((HERE / 'score.json').read_text())
    harmony = json.loads((HERE / 'harmony.json').read_text()) if connected else {}
    arrangements = {}
    for name, score in scores.items():
        events = arrange(score, connected)
        if connected:
            events.extend(connected_harmony(score, harmony[name]))
        arrangements[name] = events
    urls = {source(instrument, pitch)[1] for notes in arrangements.values() for instrument, pitch, *_ in notes}
    with ThreadPoolExecutor(max_workers=12) as pool:
        list(pool.map(download, sorted(urls)))
    for name, score in scores.items():
        audio = mix_loop(score, arrangements[name])
        assert np.all(np.isfinite(audio)) and np.max(np.abs(audio)) <= .391
        assert np.max(np.abs(audio[-1] - audio[0])) < .004
        export(f"{name}-connected" if connected else name, audio)
        rms = 20 * np.log10(np.sqrt(np.mean(audio ** 2)))
        print(f"{score['title']} · {len(audio)/RATE:.2f}s · {rms:.1f} dBFS RMS", flush=True)


if __name__ == '__main__':
    main()
