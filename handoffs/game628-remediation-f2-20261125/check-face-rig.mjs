import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { AnimationMixer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';

const resolve = path => fileURLToPath(new URL(path, import.meta.url));
globalThis.location = new URL('http://127.0.0.1:20628/?sole-probe=1');
globalThis.window = new EventTarget();
globalThis.window.parent = globalThis.window;
globalThis.document = { referrer: '' };

const vite = await createServer({
  configFile: resolve('./vite.config.mjs'),
  cacheDir: resolve('./.vite-face-probe'),
  server: { middlewareMode: true, watch: null },
  appType: 'custom',
});
try {
  const { ModelPool } = await vite.ssrLoadModule(resolve('../../src/renderer/three/models.ts'));
  const { selectStreetFace } = await vite.ssrLoadModule(resolve('../game628-remediation-f1-20261125/street-face.ts'));
  const path = '../game628-remediation-f1-20261125/site/art/street-performers/traveler-martial-title-faces.glb';
  const source = Uint8Array.from(await readFile(resolve(path))).buffer;
  const rows = [];
  for (const [id,key,accepted] of [
    ['0010','street-player-performances-martial.face-v1-0010',true],
    ['1222','street-player-performances-martial.face-v1-1222',true],
    ['0010','street-player-performances-martial.face-v1-xxxx',false],
    ['0010','unrelated-player-rig.face-v1-0010',false],
  ]) {
    const seen = [];
    const onSample = ({ detail }) => seen.push(detail);
    window.addEventListener('game628:f2-contact', onSample);
    const derived = selectStreetFace(source, id);
    const { scene, animations } = await new GLTFLoader().parseAsync(derived, '');
    const pool = new ModelPool();
    pool.instances.set('player',scene);
    pool.keyOf.set('player', key);
    pool.anims.set('player', {mixer: new AnimationMixer(scene), clips: animations});
    const idle = { clip:'idle', loop:true, speed:1 };
    let millis = 8;
    const frames = seconds => {
      for (let i = 0; i < 120 * seconds; i++) {
        millis += 1000 / 120;
        pool.update(millis);
      }
    };
    pool.applyAnim('player',idle);
    frames(1);
    pool.applyAnim('player',{clip:'walk',loop:true,speed:1.3013122487045492});
    frames(1);
    pool.applyAnim('player',idle);
    frames(1);
    window.removeEventListener('game628:f2-contact', onSample);
    if (accepted) {
      assert.ok(seen.length >= 350 && seen.every(event => event.modelKey === key));
      assert.ok(seen.some(event => Math.abs(event.offset) > .01));
      assert.ok(seen.every(event => Math.abs(event.height) < 1e-9));
    } else assert.equal(seen.length,0);
    rows.push({ id, key, accepted, sampleCount: seen.length, derivedSha256: createHash('sha256').update(new Uint8Array(derived)).digest('hex'),
      maxAbsSoleHeightM: seen.length ? Math.max(...seen.map(row => Math.abs(row.height))) : null });
  }
  assert.notEqual(rows[0].derivedSha256,rows[1].derivedSha256);
  await writeFile(new URL('evidence/face-rig-contract.json', import.meta.url),JSON.stringify(rows,null,2)+'\n');
  console.log(JSON.stringify(rows,null,2));
} finally {
  await vite.close();
}
