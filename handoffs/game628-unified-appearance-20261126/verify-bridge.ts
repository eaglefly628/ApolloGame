import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  appearanceAtTitle, appearanceFromFace, appearanceModelBytes, describeAppearance, firstAppearance,
  readStoredAppearance, serializeConfirmedAppearance,
} from './appearance-bridge.js';

const source = process.argv[2];
const assets = source ? resolve(source, 'site/appearance-preview/art/face-studio-20261120') : undefined;
const original = appearanceAtTitle(null,false);
assert.equal(original.source,'first');
assert.equal(original.player.face,'v2.0110.1.3.4.3.3.w.3.0.0.1.0.0.0.1');
assert.equal(appearanceAtTitle(null,true).source,'needs-confirmation');
assert.equal(appearanceAtTitle('{broken',false).source,'needs-confirmation');

const male = {...firstAppearance,body:'0201',look:{...firstAppearance.look,starter:0,headShape:6,hair:5}};
const female = {...firstAppearance,body:'0000',look:{...firstAppearance.look,headShape:11,hairColor:0}};
for (const selection of [male,female,firstAppearance]) {
  const raw = serializeConfirmedAppearance(selection);
  const restored = appearanceAtTitle(raw,true);
  assert.equal(restored.source,'saved');
  assert.equal(serializeConfirmedAppearance(restored.player.selection),raw);
  const route = appearanceFromFace(new URLSearchParams({face:restored.player.face}))!;
  assert.equal(route.version,2);
  assert.equal(route.modelKey,restored.player.modelKey);
  if (assets) {
    const data=readFileSync(resolve(assets,`avatar-${selection.body}.gltf`));
    const bytes = new Uint8Array(data).buffer;
    const compatible = JSON.parse(new TextDecoder().decode(appearanceModelBytes(route,bytes)));
    const names = new Set(compatible.animations.map((clip:{name:string})=>clip.name));
    for (const clip of ['idle','walk','wave','dance','clap','bow','martial']) assert.ok(names.has(clip),clip);
    const head = compatible.nodes.find((node:{name:string})=>node.name==='head');
    assert.equal(compatible.meshes[head.mesh].weights.length,11);
  }
}
const old = {...male,look:Object.fromEntries(Object.entries(male.look).filter(([field])=>field!=='headShape'))};
assert.equal(readStoredAppearance(JSON.stringify(old))?.look.headShape,1);
assert.equal(readStoredAppearance(JSON.stringify({...male,look:{...male.look,headShape:12}})),undefined);
assert.equal(readStoredAppearance(JSON.stringify({...male,look:{...male.look,starter:'1'}})),undefined);
assert.throws(()=>appearanceFromFace(new URLSearchParams('face=v1.0010&face=v1.1111')));
const legacy = appearanceFromFace(new URLSearchParams('face=v1.1222'))!;
assert.equal(legacy.version,1);
if (source) {
  const originalBank=readFileSync(resolve(source,'site/art/street-performers/traveler-martial-title-faces.glb'));
  const selected=appearanceModelBytes(legacy,new Uint8Array(originalBank).buffer);
  assert.ok(selected.byteLength>0);
}
assert.equal(describeAppearance(male).selection.look.starter,0);

console.log('Appearance contract passed: first profile, existing profile, invalid save, both starters, legacy head default, v1 and duplicate URLs.');
if (assets) console.log('Frozen v1 and v2 geometry and animation data passed.');
