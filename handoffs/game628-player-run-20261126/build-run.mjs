import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AnimationMixer, Box3, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const sourceId = 'jog-forward-125710901';
const library = process.env.APOLLO_MOTION_LIBRARY ?? join(homedir(), 'ApolloAssets/motion-lib-full-frames');
const basePath = new URL('../game628-player-foot-ik-v1/touchdown-candidate/traveler-martial-preview.glb', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = JSON.parse(await readFile(join(library, 'catalog.json')));
const sourceRecord = catalog.clips.find(clip => clip.id === sourceId);
const sourceBytes = await readFile(join(library, sourceRecord.file));
assert.equal(hash(sourceBytes), sourceRecord.sha256);
const base = await readFile(basePath);
const load = bytes => new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
const source = await load(sourceBytes);
const target = await load(base);
const motion = source.animations[0];
const hipTrack = motion.tracks.find(track => track.name === 'Hips.position');
const targetHip = target.scene.getObjectByName('Hips');
const sourceHip = source.scene.getObjectByName('Hips');
const rest = targetHip.position.clone();
const trackStart = new Vector3().fromArray(hipTrack.values);
const trackEnd = new Vector3().fromArray(hipTrack.values, hipTrack.values.length - 3);
const strideM = Math.hypot(trackEnd.x - trackStart.x, trackEnd.y - trackStart.y) *
  targetHip.parent.getWorldScale(new Vector3()).x;
const mixer = new AnimationMixer(source.scene);
const action = mixer.clipAction(motion).setLoop(LoopOnce, 0);
action.clampWhenFinished = true;
action.play();
const bones = motion.tracks.filter(track => track.name.endsWith('.quaternion')).map(track => {
  const name = track.name.slice(0, -'.quaternion'.length);
  const from = source.scene.getObjectByName(name);
  const to = target.scene.getObjectByName(name);
  assert.equal(from.parent.name, to.parent.name);
  if (from !== sourceHip) assert.ok(from.position.distanceTo(to.position) < .005, name);
  return { name, from, to, samples: [] };
});
assert.ok(bones.length >= 60);
const shoes = ['Left-sole', 'Right-sole'].map(name => target.scene.getObjectByName(name));
const box = new Box3();
const positions = [];
const lows = [];
const count = Math.ceil(motion.duration * 120);
const times = Array.from({length: count + 1}, (_, i) => motion.duration * i / count);
for (const time of times) {
  mixer.setTime(time);
  const line = trackStart.clone().lerp(trackEnd, time / motion.duration);
  targetHip.position.set(rest.x + sourceHip.position.x - line.x,
    rest.y + sourceHip.position.y - line.y, sourceHip.position.z);
  for (const { from, to, samples } of bones) {
    to.quaternion.copy(from.quaternion);
    samples.push(...to.quaternion.toArray());
  }
  target.scene.updateMatrixWorld(true);
  lows.push(shoes.map(shoe => box.setFromObject(shoe, true).min.y));
  positions.push(targetHip.position.clone());
}
const minHeights = lows.map(points => Math.min(...points));
const ordered = minHeights.toSorted((a, b) => a - b);
const groundOffset = ordered[Math.floor(ordered.length * .15)];
const localHeightUnit = targetHip.parent.matrixWorld.elements[9];
assert.ok(Math.abs(localHeightUnit) > .001);
const hipSamples = positions.flatMap((p, i) => {
  const correction = -Math.min(groundOffset, minHeights[i]);
  p.z += correction / localHeightUnit;
  return p.toArray();
});
const contacts = lows.map((points, i) => points.map(height => height - Math.min(groundOffset, minHeights[i])));
const flight = Math.max(...contacts.map(points => Math.min(...points)));
assert.ok(flight > .015 && contacts.flat().every(y => y >= -1e-9));
const strikes = [0, 1].map(side => {
  const index = contacts.findIndex((points, i) => points[side] < .004 && contacts[(i + count - 1) % count][side] >= .004);
  assert.ok(index >= 0);
  return times[index] / motion.duration;
});

const size = base.readUInt32LE(12);
const doc = JSON.parse(base.subarray(20, 20 + size));
const bin = base.subarray(28 + size);
const chunks = [bin];
let offset = bin.length;
function append(data, type, dimensions) {
  const bytes = Buffer.from(Float32Array.from(data).buffer);
  const bufferView = doc.bufferViews.push({buffer: 0, byteOffset: offset, byteLength: bytes.length}) - 1;
  offset += bytes.length;
  chunks.push(bytes);
  return doc.accessors.push({bufferView, componentType: 5126, count: data.length / dimensions, type,
    ...(dimensions === 1 ? {min: [data[0]], max: [data.at(-1)]} : {})}) - 1;
}
const input = append(times, 'SCALAR', 1);
const animation = {name: 'run', channels: [], samplers: []};
function track(name, path, data, dimensions) {
  const node = doc.nodes.findIndex(entry => entry.name === name);
  assert.ok(node >= 0);
  animation.channels.push({sampler: animation.samplers.length, target: {node, path}});
  animation.samplers.push({input, output: append(data, 'VEC' + dimensions, dimensions), interpolation: 'LINEAR'});
}
for (const {name, samples} of bones) track(name, 'rotation', samples, 4);
track('Hips', 'translation', hipSamples, 3);
doc.animations.push(animation);
doc.buffers[0].byteLength = offset;
const json = Buffer.from(JSON.stringify(doc));
const padded = Math.ceil(json.length / 4) * 4;
const header = Buffer.alloc(28 + padded, 32);
for (const [place, value] of [[0, 0x46546c67], [4, 2], [8, header.length + offset],
  [12, padded], [16, 0x4e4f534a], [20 + padded, offset], [24 + padded, 0x004e4942]]) header.writeUInt32LE(value, place);
json.copy(header, 20);
const result = Buffer.concat([header, ...chunks]);
const output = await load(result);
assert.deepEqual(output.animations.map(clip => clip.name), [...target.animations.map(clip => clip.name), 'run']);
const report = {sourceId, sourceSha256: sourceRecord.sha256, baseSha256: hash(base), outputSha256: hash(result),
  durationS: motion.duration, strideM, nominalSpeedPerTick: strideM / motion.duration / 60,
  strikes, sampledFlightPeakMm: flight * 1000, rotationTracks: bones.length};
await writeFile(new URL('traveler-run.glb', import.meta.url), result);
await writeFile(new URL('run-asset.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(report);
