import {describe,it,expect,vi} from 'vitest';
import {Engine} from '@runtime/engine.js';
import {QueuedInputSource} from '@net/host/queued-input.js';
import {applyCommands} from '@net/commands.js';
import {hashWorld} from '@net/world-hash.js';
import {readTargetGame,festivalTargetCapability} from './game.js';
import {parseManifestDetailed} from '@assembly/manifest.js';
import canonicalManifest from '../../library/game628-festival-target-v1/manifest.json';
import {createTargetGame,TARGET_CONFIG,targetBlueprint,type Aim,type TargetGame} from './game.js';
import type {Velocity,Transform,StringVar} from '@engine/protocol/components.js';

function finish(g:TargetGame){for(let i=0;i<1000&&g.read().phase==='flying';i++)g.step();expect(g.read().phase).not.toBe('flying');return g.read().lastShot!;}
function fire(g:TargetGame,aim:Aim){g.action('release',aim);g.step();return finish(g);}
describe('festival native contact',()=>{
 it('finds real playable release samples without a second trajectory evaluator',()=>{
  const found:Record<string,unknown>={};
  for(const angle of [15,20,25,30,35,40,45,50,55,60,65])for(let i=0;i<=20;i++){
   const g=createTargetGame();const aim={angle,power:i/20};const shot=fire(g,aim);const key=shot.targetId??shot.reason;
   if(!found[key])found[key]={aim,shot,maxStep:g.read().maxObservedStep};
   expect(g.read().maxObservedStep).toBeLessThan(TARGET_CONFIG.maxStep);g.dispose();
  }
  expect(found.near).toBeTruthy();expect(found.far).toBeTruthy();expect(found.screen).toBeTruthy();expect(found.ground).toBeTruthy();
 });
});

const NEAR={angle:15,power:1};
const FAR={angle:30,power:1};
describe('release, scoring and lifecycle',()=>{
 it('uses one fixed grip and the measured emit offset for every authored aim',()=>{
  const g=createTargetGame();for(const angle of [15,35,65]){g.action('aim',{angle,power:.5});g.step();const v=g.read(),d=v.aimDirection;expect(v.launchPoint).toEqual({x:TARGET_CONFIG.grip.x+.18*d.x-.025*d.y,y:TARGET_CONFIG.grip.y+.18*d.y+.025*d.x});}g.dispose();
 });
 it('reads the actual native first-tick integration from the measured emit',()=>{
  const g=createTargetGame();g.action('aim',FAR);g.step();const before=g.read();g.action('release');g.step();const v=g.read(),p=v.activeArrow!.tip;expect(p.x).toBeCloseTo(before.launchPoint.x+before.aimDirection.x*.025,12);expect(p.y).toBeCloseTo(before.launchPoint.y+before.aimDirection.y*.025+TARGET_CONFIG.gravity,12);expect(g.engine.world.getComponent<Velocity>(v.activeArrow!.shotId,'Velocity')!.vy).toBeCloseTo(before.aimDirection.y*.025+TARGET_CONFIG.gravity,12);g.dispose();
 });
 it('weak release actually lands on the original ground surface',()=>{
  const g=createTargetGame();const s=fire(g,{angle:15,power:0});expect(s.reason).toBe('ground');expect(s.position.y).toBeCloseTo(.01,12);expect(s.position.x).toBeLessThan(-.75);expect(s.score).toBe(0);g.dispose();
 });
 it('the real low screen wins before the target behind it',()=>{
  const g=createTargetGame();const s=fire(g,{angle:15,power:.35});expect(s.reason).toBe('screen');expect(s.position.x).toBeCloseTo(-.76,12);expect(s.targetId).toBeUndefined();expect(g.read().events.filter(e=>e.kind==='targetHit')).toHaveLength(0);g.dispose();
 });
 it('near contact is resolved onto the measured front, not the full-model bounds',()=>{
  const g=createTargetGame();const s=fire(g,NEAR);expect(s.targetId).toBe('near');expect(s.score).toBe(30);expect(s.position.x).toBeCloseTo(1.2-.068-.01,12);expect(Math.abs(s.position.y-.96)).toBeLessThan(.07);g.dispose();
  // Controlled incoming shots still use native motion/contact/resolve. Probe both sides
  // of each measured color edge; exposed straw belongs to the next outer score band.
  for(const target of TARGET_CONFIG.targets){
   const scores=target.id==='near'?[30,20,10,5]:[50,35,20,10];
   for(const [i,radius] of [.07,.19,.32].entries())for(const sign of [-1,1]){
    const fixture=createTargetGame();fixture.action('release',NEAR);fixture.step();const id=fixture.read().activeArrow!.shotId;
    const t=fixture.engine.world.getComponent<Transform>(id,'Transform')!;t.x=target.center.x-.025;t.y=target.center.y+radius+sign*.000001;
    const v=fixture.engine.world.getComponent<Velocity>(id,'Velocity')!;v.vx=.02;v.vy=0;fixture.engine.world.removeComponent(id,'Acceleration');
    const raw=fixture.engine.world.getComponent<StringVar>('festival-target-state','StringVar')!;const state=JSON.parse(raw.value);state.previousTip={x:t.x,y:t.y};raw.value=JSON.stringify(state);
    fixture.step();expect(fixture.read().lastShot).toMatchObject({targetId:target.id,score:scores[sign<0?i:i+1]});fixture.dispose();
   }
  }
 });
 it('a long release clears the near target and reaches the real far target',()=>{
  const g=createTargetGame();const s=fire(g,FAR);expect(s.targetId).toBe('far');expect(s.score).toBe(50);expect(s.position.x).toBeCloseTo(4.5-.068-.01,12);expect(Math.abs(s.position.y-1.2)).toBeLessThan(.07);console.log('FINAL_PLAYABLE_RELEASES',JSON.stringify({near:NEAR,far:FAR,short:{angle:15,power:0},screen:{angle:15,power:.35},farShot:s}));g.dispose();
 });
 it('the visible stage is a separate miss collider with zero score',()=>{
  const g=createTargetGame();const s=fire(g,{angle:20,power:.65});expect(s.reason).toBe('stage');expect(s.score).toBe(0);expect(s.position.y).toBeCloseTo(.24+.01,12);expect(s.position.x).toBeGreaterThan(0);expect(s.position.x).toBeLessThan(2.4);g.dispose();
 });
 it('does not count the proxy corner or back surface as a scored bullseye',()=>{
  const g=createTargetGame();const s=fire(g,{angle:20,power:.95});expect(s.reason).toBe('rim');expect(s.score).toBe(0);g.dispose();
 });
 it('settlement depends on the real Overlap capability, not a game-side formula',()=>{
  const b=targetBlueprint();b.capabilities=b.capabilities.filter(c=>c.id!=='d1-overlap-detect');const input=new QueuedInputSource('festival-player'),engine=new Engine({input});engine.load(b);input.enqueueAction('festival.release',{arg:JSON.stringify(FAR)});for(let i=0;i<1000;i++){applyCommands(engine.world,input.commandsForTick(i+1));engine.world.tick();if(readTargetGame(engine.world).phase!=='flying'&&i>0)break;}expect(readTargetGame(engine.world).lastShot!.kind).toBe('miss');expect(readTargetGame(engine.world).lastShot!.reason).toBe('bounds');
 });
 it('allows the next release only after exactly 0.6 simulated seconds',()=>{
  const g=createTargetGame();fire(g,NEAR);const end=g.read().tick;g.action('release',FAR);g.step();expect(g.read().shotsUsed).toBe(1);g.step(TARGET_CONFIG.cooldownTicks-2);expect(g.read().phase).toBe('cooldown');g.action('release',FAR);g.step();expect(g.read().tick-end).toBe(TARGET_CONFIG.cooldownTicks);expect(g.read().shotsUsed).toBe(2);expect(g.read().phase).toBe('flying');g.dispose();
 });
 it('spammed releases settle once per shot and previously hit targets still score',()=>{
  const g=createTargetGame();for(let n=0;n<5;n++){if(g.read().phase==='cooldown')g.step(TARGET_CONFIG.cooldownTicks);for(let i=0;i<12;i++)g.action('release',NEAR);g.step();g.action('release',FAR);const shot=finish(g);expect(shot.targetId).toBe('near');expect(g.read().shotsUsed).toBe(n+1);expect(g.read().shots).toHaveLength(n+1);}expect(g.read().phase).toBe('result');expect(g.read().score).toBe(150);g.action('release',FAR);g.step(500);expect(g.read().score).toBe(150);expect(g.read().events.filter(e=>e.kind==='result')).toHaveLength(1);expect(g.read().events.filter(e=>e.kind==='targetHit')).toHaveLength(5);g.dispose();
 });
 it('restart clears finished arrows and round values without replaying old events',()=>{
  const g=createTargetGame();for(let n=0;n<5;n++){if(n)g.step(TARGET_CONFIG.cooldownTicks);fire(g,NEAR);}const seq=g.read().seq;g.action('restart');g.step();expect(g.read()).toMatchObject({round:2,phase:'ready',shotsUsed:0,score:0,lastShot:null,activeArrow:null,shots:[]});expect(g.read().seq).toBe(seq+1);expect(g.engine.world.query('Transform').filter(([id])=>id.startsWith('festival-arrow-'))).toHaveLength(0);expect(fire(g,FAR).shotId).toBe('festival-arrow-2-1');g.dispose();
 });
 it('rejects restarting a flying round, so arrows cannot be refunded',()=>{
  const g=createTargetGame();g.action('release',FAR);g.step();g.action('restart');g.step();expect(g.read()).toMatchObject({phase:'flying',shotsUsed:1,round:1});g.dispose();
 });
 it('rejects malformed, foreign, out-of-range and wrong-phase releases',()=>{
  const g=createTargetGame();for(const arg of ['{}','null','[]','{"angle":30,"power":-1}','{"angle":30,"power":2}','{"angle":999,"power":1}','bad'])g.input.enqueue({source:'festival-player',key:'festival.release',phase:'action',arg});g.input.enqueue({source:'other',key:'festival.release',phase:'action'});g.input.enqueue({source:'festival-player',key:'festival.release',phase:'down'});g.step();expect(g.read().shotsUsed).toBe(0);expect(g.read().phase).toBe('ready');g.dispose();
 });
 it('quantizes aim once, then ignores mid-flight aim changes',()=>{
  const g=createTargetGame();g.action('aim',{angle:33,power:.7});g.step();expect(g.read().angle).toBe(35);g.action('release');g.step();g.action('aim',NEAR);g.step();expect(g.read().angle).toBe(35);g.dispose();
 });
 it('has no topology warning and uses native motion -> contacts -> resolve -> rules order',()=>{
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});const g=createTargetGame();const ids=g.engine.world.getSortedSystems().map(s=>s.id);expect(ids.indexOf('accel-apply')).toBeLessThan(ids.indexOf('motion-apply'));expect(ids.indexOf('motion-apply')).toBeLessThan(ids.indexOf('overlap-detect'));expect(ids.indexOf('overlap-detect')).toBeLessThan(ids.indexOf('collision-resolve'));expect(ids.indexOf('collision-resolve')).toBeLessThan(ids.indexOf('festival-target-settle'));fire(g,FAR);expect(warn).not.toHaveBeenCalled();warn.mockRestore();g.dispose();
 });
 it('opt-in trace explains rejects and outcomes without changing deterministic hash',()=>{
  const a=createTargetGame(),b=createTargetGame();b.engine.world.createEntity('trace');b.engine.world.addComponent('trace',{type:'DebugTrace',events:[],max:500});a.action('release',FAR);b.action('release',FAR);a.step();b.step();a.action('release');b.action('release');for(let i=0;i<500;i++){a.step();b.step();}expect(a.read()).toEqual(b.read());expect(hashWorld(a.engine.world)).toBe(hashWorld(b.engine.world));const trace=b.engine.world.getComponent<any>('trace','DebugTrace');expect(trace.events.some((e:any)=>e.kind==='reject')).toBe(true);expect(trace.events.some((e:any)=>e.kind==='decision'&&e.what==='target')).toBe(true);expect(trace.events.every((e:any)=>['reject','transition','decision','commit'].includes(e.kind))).toBe(true);a.dispose();b.dispose();
 });
 it('off/low/full presentation inputs cannot affect results or deterministic hashes',()=>{
  const games=[0,1,2].map(level=>{const g=createTargetGame();g.engine.world.createEntity('fx');g.engine.world.addComponent('fx',{type:'Vfx3D',kind:'spark',count:level*20,trigger:level});return g;});for(const g of games){fire(g,FAR);g.step(80);}expect(games[0].read()).toEqual(games[1].read());expect(games[1].read()).toEqual(games[2].read());expect(new Set(games.map(g=>hashWorld(g.engine.world))).size).toBe(1);games.forEach(g=>g.dispose());
 });
 it('rejects unsafe discrete configuration instead of silently thickening the asset',()=>{
  const c=structuredClone(TARGET_CONFIG);c.maxStep=.13;expect(()=>createTargetGame({config:c})).toThrow(/entering side/);expect(TARGET_CONFIG.targets.map(t=>t.thickness)).toEqual([.11,.11]);expect(TARGET_CONFIG.targets.map(t=>t.stageTop)).toEqual([.24,.48]);expect(TARGET_CONFIG.targets.map(t=>t.outerRadius)).toEqual([.379186,.379186]);
 });
 it('snapshot restoration settles the same physical shot without duplicated records',()=>{
  const g=createTargetGame();g.action('release',FAR);g.step(40);const snap=g.engine.world.snapshot(),order=g.engine.world.snapshotOrder();const a=finish(g);g.engine.world.restore(snap,order);const b=finish(g);expect(b).toEqual(a);expect(g.read().shots).toHaveLength(1);expect(g.read().score).toBe(50);g.dispose();
 });
});

describe('canonical data and actual cross sections',()=>{
 it('keeps the visible under-deck opening traversable',()=>{const g=createTargetGame();const s=fire(g,{angle:20,power:1});expect(s.reason).toBe('ground');expect(s.position.x).toBeGreaterThan(4);g.dispose();});
 it('canonical manifest loads the same ready world and executes the same native hit',()=>{
  const p=parseManifestDetailed(canonicalManifest);expect(p.warnings).toEqual([]);const engine=new Engine();engine.load({...p.blueprint,capabilities:[...p.blueprint.capabilities,festivalTargetCapability]});const input=new QueuedInputSource('festival-player');input.enqueueAction('festival.release',{arg:JSON.stringify(FAR)});for(let i=0;i<1000;i++){applyCommands(engine.world,input.commandsForTick(i+1));engine.world.tick();if(readTargetGame(engine.world).lastShot)break;}expect(readTargetGame(engine.world).lastShot).toMatchObject({targetId:'far',score:50});
 });
});
