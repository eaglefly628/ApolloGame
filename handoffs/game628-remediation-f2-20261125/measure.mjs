import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { AnimationMixer, Box3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bindSoles, groundMixedPose, restoreSolePose } from '../game628-foot-contact-20261122/sole-contact.ts';

const base = new URL('../game628-bakery-weather-integrated-20261125/', import.meta.url);
const assetPath = 'site/art/street-performers/traveler-martial-preview.glb';
const [asset, sceneData] = await Promise.all([readFile(new URL(assetPath, base)),
  readFile(new URL('site/scenes/crowd-street.json', base), 'utf8')]);
const manifest = JSON.parse(sceneData);
const player = manifest.manifest.entities.player;
const rate = player.Controllable.speed / manifest.characters.find(row => row.entity === 'player').nominalSpeedPerTick;
const hz = 120, blendSeconds = .25;

async function replay(enabled) {
  const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(asset).buffer, '');
  const contact = bindSoles(scene);
  assert.ok(contact);
  const mixer = new AnimationMixer(scene);
  const idle = mixer.clipAction(animations.find(clip => clip.name === 'idle'));
  const walk = mixer.clipAction(animations.find(clip => clip.name === 'walk'));
  walk.setEffectiveTimeScale(rate);
  const sample = (clip, action) => Array.from({ length: hz }, (_, phase) => {
    restoreSolePose(contact);
    mixer.update(1 / hz);
    groundMixedPose(contact, clip, enabled, false);
    const shoes = contact.shoes.map(shoe => new Box3().setFromObject(shoe, true).min.y);
    return { phase: (phase + 1) / hz, clipTime: action.time, shoes, minimum: Math.min(...shoes) };
  });
  idle.reset().play();
  const settled = sample('idle', idle);
  walk.reset().fadeIn(blendSeconds).play();
  idle.fadeOut(blendSeconds);
  const start = sample('walk', walk);
  idle.reset().fadeIn(blendSeconds).play();
  walk.fadeOut(blendSeconds);
  const stop = sample('idle', idle);
  return { settled, start, stop };
}
const [disabled, enabled] = await Promise.all([replay(false), replay(true)]);
const summary = {};
for (const phase of ['start', 'stop']) {
  const worstIndex = disabled[phase].reduce((min, item, index, rows) => item.minimum < rows[min].minimum ? index : min, 0);
  const before = disabled[phase][worstIndex], after = enabled[phase][worstIndex];
  const expected = phase === 'start' ? -.01625260824232283 : -.014552115733192234;
  assert.ok(Math.abs(before.minimum - expected) < 1e-8, JSON.stringify({phase,before,expected}));
  assert.equal(before.clipTime, after.clipTime);
  assert.deepEqual(disabled[phase].map(row => row.clipTime), enabled[phase].map(row => row.clipTime));
  const deepest = Math.min(...enabled[phase].map(row => row.minimum));
  assert.ok(Math.abs(deepest) < 4e-16);
  summary[phase] = { before, after, deepest };
}
const result = { assetPath, assetSha256: createHash('sha256').update(asset).digest('hex'), rate, hz, blendSeconds,
  summary, disabled, enabled };
await writeFile(new URL('evidence/matched-phases.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ rate, summary }, null, 2));
