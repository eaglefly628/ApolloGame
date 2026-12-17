import {describe,it,expect} from 'vitest';
import {World} from '../../src/engine/core/world.js';
import type {BugView} from './bugs-contract.js';
import {bugSceneEntities,bugVisualPose,syncBugPresentation,bugResultFx} from './bug-scene.js';
import {BUG_NET_DRIVER} from './net-motion.js';
const options={playerId:'player',sneak:false,moving:false,run:false};
const fixture=():BugView=>({tick:999,equipped:true,crouching:false,stance:'walk',owner:'bugcatch',player:{x:300,y:0,z:20,fx:0,fz:1,speed:0},
 swing:{tick:0,duration:60,impactTick:24,number:0,outcome:'pending'},bugs:[{id:'trunk-beetle',species:'beetle',name:'甲虫',siteId:'park-tree-307',phase:'still',phaseTick:0,x:307.32,z:22.2,y:1.12,stress:0,progress:0,catchable:false}],
 held:null,delivery:'none',notice:'',lastEvent:{sequence:0,kind:'none'},bag:{used:0,capacity:16,items:[]},saveStatus:''});
describe('native creature projection',()=>{
 it('preserves park: creates no camera, character, floor, tree, or replacement platform',()=>{
  const entities=bugSceneEntities();expect(entities.player).toBeUndefined();
  expect(Object.values(entities).some(e=>'Camera3D'in e||'Model3D'in e)).toBe(false);
  expect(Object.keys(entities).every(id=>id.startsWith('bug-'))).toBe(true);
 });
 it('uses actual fled DTO height and elapsed phaseTick without double climb',()=>{
  const view=fixture();view.bugs[0]={...view.bugs[0]!,phase:'flee',phaseTick:60,progress:.4,y:1.84};
  expect(bugVisualPose(view,view.bugs[0]!,options)).toMatchObject({x:307.32,z:22.2,y:1.84,age:60,visible:true});
 });
 it('actually hides all GPU parts after flee and on stored/hidden, even with a later global tick',()=>{
  const world=new World();world.createEntity('player');world.addComponent('player',BUG_NET_DRIVER);
  for(const[id,data]of Object.entries(bugSceneEntities())){world.createEntity(id);for(const[type,value]of Object.entries(data))world.addComponent(id,{...(value as object),type});}
  for(const phase of ['hidden','stored'] as const){const view=fixture();view.bugs[0]!.phase=phase;syncBugPresentation(world,view,options);
   for(const id of Object.keys(bugSceneEntities()).filter(id=>id.startsWith('bug-trunk-beetle-')))expect(world.getComponent<any>(id,'Visibility')?.visible).toBe(false);
  }
 });
 it('keeps D1 and authoritative player state untouched while showing alert head and cue',()=>{
  const view=fixture(),world=new World();view.bugs[0]!.phase='alert';world.createEntity('player');world.addComponent('player',BUG_NET_DRIVER);
  const before=JSON.stringify(world.getComponent('player','AnimationDriver3D'));
  for(const[id,data]of Object.entries(bugSceneEntities())){world.createEntity(id);for(const[type,value]of Object.entries(data))world.addComponent(id,{...(value as object),type});}
  syncBugPresentation(world,view,options);expect(JSON.stringify(world.getComponent('player','AnimationDriver3D'))).toBe(before);
  for(const type of ['Transform','Transform3D','Velocity','AnimState3D','AnimGraph3D','AnimationDriverPlayback3D'])expect(world.getComponent('player',type)).toBeUndefined();
  expect(world.getComponent<any>('bug-trunk-beetle-alert','Visibility').visible).toBe(true);
  expect(world.getComponent<any>('bug-trunk-beetle-head','Transform3D').rotX).toBe(-.4);
 });
 it('explicitly clears both species Glow opacity after alert, including stored and hidden',()=>{
  const view=fixture(),world=new World();view.bugs.push({...view.bugs[0]!,id:'flower-butterfly',species:'butterfly'});
  world.createEntity('player');world.addComponent('player',BUG_NET_DRIVER);
  for(const[id,data]of Object.entries(bugSceneEntities())){world.createEntity(id);for(const[type,value]of Object.entries(data))world.addComponent(id,{...(value as object),type});}
  for(const phase of ['alert','hidden','stored','still','flee'] as const){
   for(const bug of view.bugs)bug.phase=phase;syncBugPresentation(world,view,options);
   for(const bug of view.bugs)expect(world.getComponent<any>(`bug-${bug.id}-glow`,'Glow3D').opacity).toBe(phase==='alert'?.2:0);
  }
 });
 it('projects held insect into the actual local baked net mouth, never the old spawn',()=>{
  const view=fixture();view.bugs[0]!.phase='held';view.held={protocol:'game628.bug-rework.capture.v1',id:'r',speciesId:'trunk-beetle',itemKind:'insect-treebug',siteId:'park-tree-307',spawnId:'s',capturedTick:24,day:1};
  view.swing.tick=24;const result=bugVisualPose(view,view.bugs[0]!,options);
  expect(result.x).toBeCloseTo(299.865,5);expect(result.z).toBeCloseTo(21.1277785,5);expect(result.y).toBeCloseTo(1.0169165,5);expect(result.visible).toBe(true);
 });
 it('keeps a stored insect hidden in idle even when the previous outcome was caught',()=>{
  const view=fixture();view.bugs[0]!.phase='stored';view.delivery='stored';view.swing={...view.swing,tick:0,outcome:'caught',speciesId:'trunk-beetle'};
  expect(bugVisualPose(view,view.bugs[0]!,options).visible).toBe(false);
 });
 it('temporarily projects this swing stored catch into the net through recovery without changing inventory',()=>{
  const view=fixture(),world=new World();view.bugs[0]!.phase='stored';view.delivery='stored';view.bag={used:1,capacity:16,items:[{kind:'insect-treebug',name:'甲虫',count:1}]};
  world.createEntity('player');world.addComponent('player',BUG_NET_DRIVER);
  for(const[id,data]of Object.entries(bugSceneEntities())){world.createEntity(id);for(const[type,value]of Object.entries(data))world.addComponent(id,{...(value as object),type});}
  for(const[tick,visible]of[[23,false],[24,true],[43,true],[60,true],[61,false],[0,false]] as const){
   view.swing={...view.swing,tick,outcome:'caught',speciesId:'trunk-beetle'};const before=JSON.stringify(view),pose=bugVisualPose(view,view.bugs[0]!,options);syncBugPresentation(world,view,options);
   expect(pose.visible).toBe(visible);expect(world.getComponent<any>('bug-trunk-beetle-body','Visibility').visible).toBe(visible);expect(JSON.stringify(view)).toBe(before);
   if(visible){const held=structuredClone(view);held.bugs[0]!.phase='held';held.held={protocol:'game628.bug-rework.capture.v1',id:'r',speciesId:'trunk-beetle',itemKind:'insect-treebug',siteId:'park-tree-307',spawnId:'s',capturedTick:24,day:1};
    const reference=bugVisualPose(held,held.bugs[0]!,options);expect([pose.x,pose.y,pose.z,pose.scale]).toEqual([reference.x,reference.y,reference.z,reference.scale]);
   }
  }
 });
 it('does not replay a stored insect on the next empty swing or another species catch',()=>{
  const view=fixture();view.bugs[0]!.phase='stored';view.swing={...view.swing,number:2,tick:50,outcome:'empty',speciesId:'trunk-beetle'};
  expect(bugVisualPose(view,view.bugs[0]!,options).visible).toBe(false);
  view.swing={...view.swing,outcome:'caught',speciesId:'flower-butterfly'};expect(bugVisualPose(view,view.bugs[0]!,options).visible).toBe(false);
 });
 it('distinguishes brief caught pollen and empty arc, and hides both before/after the impact window',()=>{
  const view=fixture(),world=new World();world.createEntity('player');world.addComponent('player',BUG_NET_DRIVER);
  for(const[id,data]of Object.entries(bugSceneEntities())){world.createEntity(id);for(const[type,value]of Object.entries(data))world.addComponent(id,{...(value as object),type});}
  view.swing={...view.swing,tick:25,outcome:'caught'};view.lastEvent.kind='stored';syncBugPresentation(world,view,options);
  expect(world.getComponent<any>('bug-result-pollen-0','Visibility').visible).toBe(true);expect(world.getComponent<any>('bug-result-empty-arc','Visibility').visible).toBe(false);expect(world.getComponent<any>('bug-result-empty-arc','Line3D').opacity).toBe(0);
  view.swing.outcome='empty';syncBugPresentation(world,view,options);
  expect(world.getComponent<any>('bug-result-pollen-0','Visibility').visible).toBe(false);expect(world.getComponent<any>('bug-result-empty-arc','Visibility').visible).toBe(true);
  for(const tick of[0,23,42,60]){view.swing.tick=tick;expect(bugResultFx(view,options).visible).toBe(false);syncBugPresentation(world,view,options);
   expect(world.getComponent<any>('bug-result-empty-arc','Visibility').visible).toBe(false);expect(world.getComponent<any>('bug-result-empty-arc','Line3D').opacity).toBe(0);expect(world.getComponent<any>('bug-result-pollen-0','Visibility').visible).toBe(false);
  }
 });
});
