"""Render beat-aligned acoustic stems and two audio design auditions."""
import importlib.util
import json
import math
from pathlib import Path
import shutil
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
AUDIO = HERE.parents[1] / 'public/games/game628/audio'
OUT = AUDIO / 'adaptive-20261201'
sys.dont_write_bytecode = True


def load(name, folder):
    path = HERE.parent / folder / 'render.py'
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sys.path.insert(0, str(HERE.parent / 'game628-audio-20261126'))
samples = load('acoustic', 'game628-acoustic-music-20261128')
studio = load('effects', 'game628-audio-20261126')
MIX = json.loads((HERE / 'mix.json').read_text())
RATE = samples.RATE


def stems():
    suites = json.loads((HERE.parent / 'game628-activity-audio-20261201/cues.json').read_text())
    score = suites['clear']
    assert score['bpm'] == MIX['bpm'] and len(score['bars']) == MIX['bars']
    events = {id: [] for id in MIX['stems']}

    def add(stem, part, note, at, length, gain, pan):
        events[stem].append((part, samples.midi(note), at, length, gain, pan))

    chords = []
    for i, (root, chord, melody) in enumerate(score['bars']):
        start = i * score['beats']
        tones = chord.split()
        chords.append(chord)
        for step, token in enumerate(melody.split()):
            offset, pitch, dur = token.split(':')
            add('piano','piano-soft',pitch,start+float(offset),float(dur),.048 if step else .060,-.13)
        for step, onset in enumerate((.66,1.61,2.63,3.22)):
            if step != 3 or i % 4 == 1:
                add('guitar','guitar',tones[step % 3],start+onset,.54,.024,.34)
        add('bass','bass',root,start+.048,1.20,.045,-.13)
        if i % 4 != 3:
            add('bass','bass',root,start+2.12,.78,.027,-.13)
        if i % 4 != 3:
            add('cello','cello',tones[1],start+.61,2.63,.021,.25)
    events['harmony'] = samples.connected_harmony(score,chords)
    # Each stem is measured independently, then its production gain is set here.
    targets = {'piano':.031,'harmony':.023,'guitar':.026,'cello':.021,'bass':.026}
    tracks = []
    for key, notes in events.items():
        raw = samples.mix_loop(score,notes)
        audio = raw * (targets[key] / np.sqrt(np.mean(raw * raw)))
        assert np.max(np.abs(audio[0]-audio[-1])) < .003, key
        studio.export(OUT/f'{key}.flac',audio)
        tracks.append(audio)
    assert len({len(track) for track in tracks}) == 1
    return tracks


def demo(tracks):
    states = MIX['states']
    seconds_per_bar = MIX['beatsPerBar'] * 60 / MIX['bpm']
    frames = round(seconds_per_bar * 16 * RATE)
    indices = np.arange(frames) % len(tracks[0])
    starts = np.rint(np.arange(len(states)) * 4 * seconds_per_bar * RATE).astype(int)
    weights = np.zeros((frames,len(tracks)))
    ramp_length = round(MIX['transitionBeats'] * 60 / MIX['bpm'] * RATE)
    ramp = (1-np.cos(np.linspace(0,math.pi,ramp_length)))/2
    for i,(start,state) in enumerate(zip(starts,states)):
        stop = starts[i+1] if i+1 < len(starts) else frames
        weights[start:stop] = state['levels']
        if i:
            a,b=np.array(states[i-1]['levels']),np.array(state['levels'])
            weights[start:start+ramp_length]=a+(b-a)*ramp[:,None]
    preview = sum(track[indices] * weights[:,i,None] for i,track in enumerate(tracks))
    preview[-RATE//2:] *= np.linspace(1,0,RATE//2)[:,None]
    studio.export(OUT/'state-mix.m4a',preview)
    print('five aligned stems, frames per loop:',len(tracks[0]),'demo seconds:',round(len(preview)/RATE,3))


def effects():
    families = json.loads((HERE/'effects-source.json').read_text())
    bank, snippets = {}, []
    output = OUT/'interaction'
    output.mkdir(exist_ok=True)
    for row in families:
        for index,(pitch, length, touch) in enumerate(row['takes'],1):
            components=[]
            for part in row['parts']:
                at, dur, attack, freq, end, volume, wave = part
                components.append({
                    'at':at,'dur':round(dur*length,4),'attack':attack,
                    'freq':round(freq*pitch,1),'freqTo':round(end*pitch,1),
                    'gain':round(volume*touch,3),'wave':'sine' if wave=='noise' else wave,
                    **({'noise':True} if wave=='noise' else {}),
                })
            id=f"{row['id']}.{index}"
            bank[id]={'gain':row['gain'],'partials':components}
            clip=studio.sfx_audio(bank[id])
            studio.export(output/f'{id}.flac',clip)
            snippets.extend((clip,np.zeros((RATE//5,2))))
        snippets.append(np.zeros((RATE//2,2)))
    studio.export(OUT/'interaction-reel.m4a',np.concatenate(snippets))
    (OUT/'interaction-effects.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
    print(f'{len(bank)} varied interaction clips')


if __name__ == '__main__':
    OUT.mkdir(parents=True,exist_ok=True)
    samples.CACHE.mkdir(parents=True,exist_ok=True)
    demo(stems())
    effects()
    for artifact in ('audition.html', 'audition.js', 'mix.json'):
        shutil.copyfile(HERE / artifact,OUT / artifact)
