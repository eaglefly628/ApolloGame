import {finishAt} from './landing.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read = async relative => JSON.parse(await readFile(new URL(relative,import.meta.url)));
const old = '../game628-fishing-20261126/';
const source = '../game628-life-controls-20261117/public/scenes/estuary.json';
const originalBytes = await readFile(new URL(source,import.meta.url));
const estuary = JSON.parse(originalBytes);
const logic = await read(old+'logic/fishing.json');
const cast = logic.entities['fishing-flow'].GameFlow.states.find(phase=>phase.id==='casting');
const timer=cast.transitions.find(t=>t.when?.after===42) ?? cast.transitions.find(t=>JSON.stringify(t).includes('"after":42'));
if (!timer) throw Error('Cast timing anchor missing');
const adjust = value => {
  for (const key of Object.keys(value)) {
    if (key==='after' && value[key]===42) value[key]=85;
    else if (value[key] && typeof value[key]==='object') adjust(value[key]);
  }
};
adjust(timer);
const caught=logic.entities['fishing-flow'].GameFlow.states.find(phase=>phase.id==='catch');
const nextRound=caught.transitions.find(transition=>transition.to==='idle');
nextRound.after=Math.ceil(finishAt*60);

const eastBank=estuary.manifest.entities;
delete eastBank['camera-anchor'];
delete eastBank['camera-focus-offset'];
eastBank.camera={Camera3D:{mode:'orbit',yaw:.66,pitch:.30,distance:7.7,fov:39,near:.1,far:500,pivotX:-1.35,pivotY:1.09,pivotZ:.75}};
eastBank.player={Transform3D:{x:-2.2,y:0,z:1.70,rotY:2.28},
  Model3D:{modelKey:'fishing-traveler',scale:1},AnimState3D:{clip:'fish-hold',speed:1,loop:true}};
const assetIndex={version:1,assets:[{id:'fishing-traveler',type:'mesh',description:'梧桐街旅行者钓鱼动作',status:'filled',path:'/art/traveler-fishing.glb'}]};
const result={renderSource:{verified:true,kind:'estuary',source,sha256:createHash('sha256').update(originalBytes).digest('hex')},
  manifest:{...logic,entities:{...eastBank,...logic.entities}},assetIndex,
  layout:await read(old+'ui/layout.json'),theme:await read(old+'ui/theme.json')};
await writeFile(new URL('public/prototype.json',import.meta.url),JSON.stringify(result)+'\n');
