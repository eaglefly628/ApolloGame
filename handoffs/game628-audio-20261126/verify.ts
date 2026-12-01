import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { SynthAudioPort, type SfxSpec } from '../../src/services/audio/synth-audio.js';
import { SynthMusicPort, type MusicTrack } from '../../src/services/audio/synth-music.js';
import { DialogueAudio } from './dialogue-audio.js';
import bank from '../../public/games/game628/audio/dialogue.json';
import effects from '../../public/games/game628/audio/effects.json';
import music from '../../public/games/game628/audio/music.json';
import catalog from '../../public/games/game628/audio/catalog.json';
import actors from '../game628-street-audio-20261126/street-dialogue.json';
import media from '../../public/games/game628/audio/review-media.json';

const output: string[] = [];
const voice = new DialogueAudio({
  play: clip => output.push(clip),
  stopAll: () => output.push('stop'),
});
voice.present('shopkeeper-1-dialogue', 'hello');
voice.present('shopkeeper-1-dialogue', 'hello');
voice.present('shopkeeper-1-dialogue', 'pick');
voice.present('shopkeeper-0-dialogue', 'pick');
voice.setMuted(true);
voice.present('shopkeeper-0-dialogue', 'street');
voice.setMuted(false);
voice.present('shopkeeper-0-dialogue', 'street');
voice.present();
voice.present('shopkeeper-0-dialogue', 'street');
voice.present('shopkeeper-0-dialogue', 'inactive');
voice.present('toString', 'hello');
assert.deepEqual(output, ['baker.hello', 'stop', 'baker.pick', 'stop', 'fruit.pick',
  'stop', 'stop', 'stop', 'fruit.street', 'stop']);

const subtitles = catalog.lines as Record<string, { text: string }>;
for (const actor of Object.values(actors)) {
  const nodes = actor.script.nodes as Record<string, { text?: string; prompt?: string }>;
  for (const [node, data] of Object.entries(nodes)) {
    const clip = `${actor.voice}.${node}`;
    assert.ok(Object.hasOwn(bank.lines, clip), clip);
    assert.equal(subtitles[clip].text, data.text ?? data.prompt, clip);
  }
}
assert.notDeepEqual(bank.lines['baker.pick'], bank.lines['fruit.pick']);

const audioSpec = { ...effects, ...bank.lines } as Record<string, SfxSpec>;
const musicSpec = music as Record<string, MusicTrack>;
const waves = new Set(['sine', 'triangle', 'square', 'sawtooth']);
for (const [id, spec] of Object.entries(audioSpec)) {
  assert.ok(spec.partials.length && spec.gain && spec.gain <= 1, id);
  for (const part of spec.partials) {
    assert.ok(Number.isFinite(part.at) && part.at! >= 0, id);
    assert.ok(Number.isFinite(part.dur) && part.dur! > 0, id);
    assert.ok(part.gain! > 0 && part.gain! <= 1 && part.attack! > 0, id);
    if (!part.noise) {
      assert.ok(waves.has(part.wave!) && part.freq! > 0 && (part.freqTo ?? 1) > 0, id);
    }
  }
}
for (const [id, track] of Object.entries(musicSpec)) {
  assert.ok(track.notes.length && track.bpm > 0 && track.loopBeats === 64, id);
  for (const note of track.notes) {
    assert.ok(note.beat >= 0 && note.dur > 0 && note.beat + note.dur <= track.loopBeats + 1e-9, id);
    assert.ok(note.freq > 0 && note.gain! > 0 && waves.has(note.wave!), id);
  }
}

// Exercise original ports in their documented no-browser mode.
const oneShots = new SynthAudioPort(audioSpec);
for (const id of Object.keys(audioSpec)) oneShots.play(id);
oneShots.stopAll();
const tracks = new SynthMusicPort();
for (const track of Object.values(musicSpec)) {
  tracks.play(track);
  assert.equal(tracks.current, track);
  tracks.stop();
}
assert.equal(tracks.current, null);

const assetDir = resolve('public/games/game628/audio');
const shipped = new Set<string>();
for (const item of media) {
  assert.ok(/^[a-z0-9-]+(?:\/[a-z0-9-]+)?\.(flac|m4a)$/.test(item.file), item.file);
  assert.ok(!shipped.has(item.file), item.file);
  shipped.add(item.file);
  const data = readFileSync(resolve(assetDir, item.file));
  assert.equal(data.length, item.bytes, item.file);
  assert.equal(createHash('sha256').update(data).digest('hex'), item.sha256, item.file);
  assert.equal(item.file.endsWith('.flac') ? data.toString('ascii', 0, 4) : data.toString('ascii', 4, 8),
    item.file.endsWith('.flac') ? 'fLaC' : 'ftyp', item.file);
}
for (const id of ['front-day', 'back-day', 'street-night', 'rain-street', 'rain-awning', 'snow-street'] as const) {
  assert.ok(shipped.has(catalog.ambience[id].file), id);
}

assert.deepEqual(Object.keys(music), Object.keys(catalog.music));
assert.deepEqual(Object.keys(effects), Object.keys(catalog.effects));
assert.deepEqual(Object.keys(bank.lines), Object.keys(catalog.lines));
console.log(`Game628 · ${Object.keys(music).length} tracks / ${Object.keys(effects).length} SFX / ${Object.keys(bank.lines).length} voice lines / ${media.length} verified media files`);
