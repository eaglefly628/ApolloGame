"""Compile engine data and render the review edition. Run with Python, NumPy,
SciPy and macOS afconvert. No network or sample library is used."""
import json
import subprocess
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from scipy.io.wavfile import write

from score import AMBIENCE, DIALOGUE_RECEIVERS, EFFECTS, LINE_READINGS, MUSIC, VOICES
from score import compose, voice_line

HERE = Path(__file__).resolve().parent
DEST = HERE.parents[1] / 'public/games/game628/audio'
RATE = 44100
TAU = 2 * np.pi


def seconds(value):
    return round(value * RATE)


def envelope(length, attack, release):
    result = np.ones(length)
    attack = min(length, max(2, seconds(attack)))
    release = min(length - attack, max(2, seconds(release)))
    result[:attack] = np.linspace(0, 1, attack)
    if release:
        result[-release:] = np.geomspace(1, .0001, release)
    return result


def oscillator(time, frequency, end, wave_type):
    if frequency == end:
        phase = frequency * time
    else:
        delta = np.log(end / frequency) / (time[-1] + 1 / RATE)
        phase = frequency * np.expm1(delta * time) / delta
    if wave_type == 'triangle':
        return 2 / np.pi * np.arcsin(np.sin(TAU * phase))
    return np.sin(TAU * phase)


def stereo(mono, pan):
    angle = (pan + 1) * np.pi / 4
    return mono[:, None] * np.array([np.cos(angle), np.sin(angle)])


def coloration(mix, taps, wrap=False):
    for delay, level in taps:
        lag = seconds(delay)
        if wrap:
            mix += level * np.roll(mix[:, ::-1], lag, axis=0)
        else:
            mix[lag:] += level * mix[:-lag, ::-1]
    return mix


def music_audio(track):
    beat_seconds = 60 / track['bpm']
    mix = np.zeros((seconds(track['loopBeats'] * beat_seconds), 2))
    for note in track['notes']:
        start = seconds(note['beat'] * beat_seconds)
        length = min(len(mix) - start, seconds(note['dur'] * beat_seconds))
        length = max(1, length)
        time = np.arange(length) / RATE
        frequency = note['freq']
        source = oscillator(time, frequency, frequency, note['wave'])
        attack = min(.062, len(time) / RATE * .28)
        release = min(.42, len(time) / RATE * .69)
        body = .58 + .42 * np.exp(-time * (2.3 + frequency / 950))
        mono = source * envelope(length, attack, release) * body * note['gain'] * track['gain']
        pan = .30 * np.sin(np.log2(frequency) * 10.7)
        mix[start:start+length] += stereo(mono, pan)
    coloration(mix, [(0.071, .14), (.129, .11), (.204, .08), (.317, .058)], wrap=True)
    return master(mix, .61)


def sfx_audio(spec, kind='effect'):
    parts = spec['partials']
    mix = np.zeros((seconds(max(p['at'] + p['dur'] for p in parts) + .10), 2))
    random = np.random.default_rng(1628)
    for part in parts:
        start, length = seconds(part['at']), seconds(part['dur'])
        time = np.arange(length) / RATE
        attack = part['attack']
        if part.get('noise'):
            # Tint the noise in the stereo masters. The engine recipe uses its
            # built-in deterministic broadband noise source.
            source = band_noise(length, random, 390 if kind == 'effect' else 770, 5200)
        else:
            freq = part['freq']
            source = oscillator(time, freq, part.get('freqTo', freq), part['wave'])
        mono = source * envelope(length, attack, part['dur'] - attack) * part['gain'] * spec['gain']
        mix[start:start+length] += stereo(mono, 0)
    coloration(mix, [(.025, .08), (.043, .05)])
    return mix


def band_noise(size, random, lo, hi):
    freq = np.fft.rfftfreq(size, 1 / RATE)
    spectrum = np.fft.rfft(random.normal(size=size))
    band = np.exp(-.5 * (lo / np.maximum(freq, 1)) ** 2) * np.exp(-.5 * (freq / hi) ** 2)
    output = np.fft.irfft(spectrum * band, n=size)
    return output / max(1e-7, np.std(output)) * .39


def ambience_audio(key):
    random = np.random.default_rng(next(i for i, row in enumerate(AMBIENCE) if row[0] == key) + 628)
    size = seconds(32)
    time = np.arange(size) / RATE
    mix = np.zeros((size, 2))

    def texture(lo, hi, gain, sway=1.0):
        center = band_noise(size, random, lo, hi)
        for ch in range(2):
            individual = band_noise(size, random, lo, hi)
            phase = ch * .68
            motion = .80 + .22 * np.sin(TAU * time * sway / 32 + phase)
            mix[:, ch] += (center * .69 + individual * .48) * motion * gain

    def hum(freq, gain):
        # Integer cycles across the loop keep the waveform continuous.
        cycles = round(freq * 32)
        drift = .5 * np.sin(TAU * time * 3 / 32)
        env = .82 + .18 * np.sin(TAU * time * 2 / 32)
        mix[:] += stereo(np.sin(TAU * (cycles / 32) * time + drift) * env * gain, 0)

    def insert(values, at, pan):
        ids = (seconds(at) + np.arange(len(values))) % size
        mix[ids] += stereo(values, pan)

    def drop(at, strength, pan, freq):
        dur = .042 if key == 'rain-street' else .074
        length = seconds(dur)
        t = np.arange(length) / RATE
        body = oscillator(t, freq, freq * .71, 'sine') * .45
        airy = band_noise(length, random, 1400, 5100) * .55
        insert((body + airy) * envelope(length, .003, dur - .003) * strength, at, pan)

    if key in ('rain-street', 'rain-awning', 'pond'):
        texture(310, 2400 if key == 'rain-awning' else 4700, .076 if key != 'pond' else .040, 3)
        texture(77, 540, .076 if key == 'rain-awning' else .044, 2)
        count = {'rain-street': 470, 'rain-awning': 112, 'pond': 75}[key]
        for _ in range(count):
            drop(random.uniform(0, 32), random.uniform(.021, .103), random.uniform(-.95, .95), random.uniform(500, 2600))
    if key in ('front-day', 'back-day', 'street-night', 'snow-street', 'pond'):
        texture(108, 520, .058 if key != 'snow-street' else .030, 2)
        texture(730, 2720, .018 if key != 'snow-street' else .008, 3)
    if key in ('front-day', 'back-day'):
        for at, pan in [(3.4, -.45), (13.2, .63), (24.8, -.12)]:
            if key == 'back-day' and at == 13.2:
                continue
            chirp = sfx_audio(EFFECTS['street.bird'][1]).mean(axis=1)
            insert(chirp * (.37 if key == 'front-day' else .28), at, pan)
    if key in ('street-night', 'pond'):
        for beat in range(34):
            for pulse in range(3):
                length = seconds(.066)
                t = np.arange(length) / RATE
                freq = 2690 + (beat % 5) * 85
                call = oscillator(t, freq, freq * 1.05, 'sine') * envelope(length, .008, .042)
                insert(call * (.015 if key == 'pond' else .021),
                       beat * .94 + pulse * .092, (-1 if beat % 2 else 1) * .58)
    if key in ('bakery-room', 'home-room', 'bus-cabin'):
        texture(55, 290, .086 if key == 'bus-cabin' else .031, 2)
        texture(730, 1850, .014, 4)
        hum({'bakery-room': 78, 'home-room': 64, 'bus-cabin': 51}[key], .020 if key == 'bus-cabin' else .010)
        if key == 'bus-cabin':
            hum(102, .016)
        if key == 'home-room':
            for tick in range(32):
                click = sfx_audio(EFFECTS['ui.slider'][1]).mean(axis=1)
                insert(click * (.26 if tick % 2 else .20), tick + .32, .32)
    return mix


def master(mix, peak):
    return mix * peak / max(1e-7, np.max(np.abs(mix)))


def export(output, mix):
    output.parent.mkdir(parents=True, exist_ok=True)
    if not np.all(np.isfinite(mix)) or np.max(np.abs(mix)) > .98:
        raise ValueError(f'Invalid levels: {output.name}')
    with TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'source.wav'
        encoded = Path(tmp) / output.name
        write(wav, RATE, np.round(mix * 32767).astype(np.int16))
        flags = ['-f', 'flac', '-d', 'flac'] if output.suffix == '.flac' else ['-f', 'm4af', '-d', 'aac', '-q', '127', '-b', '128000']
        subprocess.run(['afconvert', str(wav), str(encoded), *flags], check=True)
        encoded.replace(output)


def json_file(name, data):
    # Keep one top-level cue per line for practical diff and review.
    rows = [f'  {json.dumps(key, ensure_ascii=False)}: {json.dumps(value, ensure_ascii=False)}'
            for key, value in data.items()]
    (DEST / name).write_text('{\n' + ',\n'.join(rows) + '\n}\n', encoding='utf-8')


def html_catalog(catalog):
    def player(item, lazy=True, loop=False):
        delayed = ' loading="lazy"' if lazy else ''
        looping = ' loop' if loop else ''
        label, path = escape(item['name']), escape(item['file'])
        return (f'<li><p>{label}</p><audio controls preload="none"{delayed}{looping} '
                f'aria-label="{label}" src="{path}"></audio></li>')

    def group(title, items, key, loop=False, lazy=True):
        entries = '\n'.join(player(item, lazy, loop) for item in items)
        return f'<section id="{key}"><h2>{title}</h2><ul>\n{entries}\n</ul></section>'

    music = [item | {'name': f"{item['name']} · {item['use']}"} for item in catalog['music'].values()]
    voices = list(catalog['lines'].values())
    effects = list(catalog['effects'].values())
    voices = [item | {'name': f"{item['name']} · {item['text']}"} for item in voices]
    document = f"""<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>《小生活》声音试听</title>
<style>
:root {{ color-scheme: light; font: 16px/1.55 "PingFang SC", system-ui, sans-serif; background: #faf4e8; color: #302315; }}
body {{ max-width: 64rem; margin: 0 auto; padding: 2rem 1rem 4rem; }}
h1, h2, p {{ margin-block: 0 .5rem; }}
h1 {{ font-family: "Songti SC", serif; font-size: clamp(2rem, 5vw, 3.75rem); }}
nav {{ display: flex; flex-wrap: wrap; gap: .85rem; margin: 1rem 0 2rem; }}
a {{ color: #833c25; }}
section {{ margin-block: 1.75rem; scroll-margin-top: 1rem; }}
ul {{ list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: .75rem; padding: 0; }}
li {{ border: 1px solid #d9c4a6; border-radius: .75rem; background: #fffaf1; padding: .75rem; }}
audio {{ width: 100%; height: 3.4rem; display: block; }}
</style>
<main>
<h1>《小生活》声音试听</h1>
<nav aria-label="试听分类">
<a href="#reels">连续试听</a><a href="#music">音乐</a><a href="#voices">角色对白</a>
<a href="#ambience">环境</a><a href="#effects">音效</a>
</nav>
{group('连续试听', catalog['reels'], 'reels', lazy=False)}
{group('音乐', music, 'music', loop=True)}
{group('角色对白', voices, 'voices')}
{group('环境', list(catalog['ambience'].values()), 'ambience', loop=True)}
{group('音效', effects, 'effects')}
</main>
</html>"""
    (DEST / 'audition.html').write_text(document, encoding='utf-8')


def build():
    catalog = dict(music={}, ambience={}, effects={}, lines={}, reels=[])
    music, effects, lines = {}, {}, {}
    for key, name, use, bpm, tonic, style, phrases in MUSIC:
        track = compose(bpm, tonic, style, phrases)
        file = f'music/{key}.m4a'
        catalog['music'][key] = dict(name=name, use=use, file=file, bpm=bpm, loopBeats=track['loopBeats'])
        music[key] = track
        export(DEST / file, music_audio(track))

    for key, name, use in AMBIENCE:
        file = f'ambience/{key}.flac'
        catalog['ambience'][key] = dict(name=name, use=use, file=file, seconds=32)
        export(DEST / file, ambience_audio(key))

    for key, (name, spec) in EFFECTS.items():
        file = f'effects/{key}.m4a'
        catalog['effects'][key] = dict(name=name, file=file)
        effects[key] = spec
        export(DEST / file, sfx_audio(spec))

    voice_reel = []
    for role, events in LINE_READINGS.items():
        for node, (subtitle, reading) in events.items():
            key = f'{role}.{node}'
            spec = voice_line(role, reading)
            file = f'voice/{key}.m4a'
            catalog['lines'][key] = dict(name=VOICES[role][0], text=subtitle, file=file)
            lines[key] = spec
            mix = sfx_audio(spec, 'voice')
            export(DEST / file, mix)
            if node == 'hello' or role not in DIALOGUE_RECEIVERS.values() and not any(
                event.startswith(f'{role}.') for event, _ in voice_reel
            ):
                voice_reel.append((key, mix))
    # A/B the same line back-to-back to isolate character timbre.
    for role in ('baker', 'fruit'):
        key = f'{role}.pick'
        voice_reel.append((key, sfx_audio(lines[key], 'voice')))
    spacers = np.zeros((seconds(.48), 2))
    export(DEST / 'voice-reel.m4a', master(np.concatenate([sample for _, mix in voice_reel
           for sample in (mix, spacers)]), .58))

    # A short scene mix provides practical balance references across buses.
    scene = music_audio(music['street-morning'])[:seconds(22)].copy() * .47
    scene += ambience_audio('front-day')[:len(scene)] * .84
    for at, spec, kind in [
        (1.2, effects['scene.arrive'], 'effect'),
        (3.1, effects['footstep.stone.1'], 'effect'), (3.55, effects['footstep.stone.2'], 'effect'),
        (4.0, effects['footstep.stone.3'], 'effect'), (4.45, effects['footstep.stone.1'], 'effect'),
        (5.25, effects['shop.door-bell'], 'effect'), (6.55, lines['baker.hello'], 'voice'),
        (12.7, effects['shop.paper-bag'], 'effect'), (13.2, effects['shop.checkout'], 'effect'),
        (15.0, lines['baker.bye'], 'voice'), (17.85, effects['door.close'], 'effect'),
        (18.8, effects['footstep.stone.3'], 'effect'), (19.3, effects['footstep.stone.1'], 'effect'),
    ]:
        start = seconds(at)
        clip = sfx_audio(spec, kind)
        scene[start:start+len(clip)] += clip * (.95 if kind == 'voice' else .76)
    scene[-seconds(1.8):] *= np.linspace(1, 0, seconds(1.8))[:, None]
    export(DEST / 'street-mix.m4a', master(scene, .66))
    catalog['reels'] = [
        dict(name='场景混音 · 逛街、进店、对话、结账', file='street-mix.m4a'),
        dict(name='角色音色连听 · 末尾为同一句对白对照', file='voice-reel.m4a'),
    ]
    json_file('music.json', music)
    json_file('effects.json', effects)
    json_file('dialogue.json', dict(receivers=DIALOGUE_RECEIVERS, lines=lines))
    json_file('catalog.json', catalog)
    html_catalog(catalog)
    print(f'{len(music)} music · {len(AMBIENCE)} ambience · {len(effects)} effects · {len(lines)} dialogue · 2 reels')


if __name__ == '__main__':
    build()
