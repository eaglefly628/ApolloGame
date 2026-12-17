import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createAnimationDriver,stepAnimationDriver} from '../../src/engine/animation/driver.js';
import {BUG_NET_DRIVER,BUG_NET_CLIP_TICKS,bugMotionSample} from './net-motion.js';
import motion from './motion/net-motion-v2.json';
import prior from './motion/net-motion-v1.json';
const options={playerId:'player',sneak:false,moving:false,run:false};
const sample={tick:200,equipped:false,swing:{tick:0,duration:60,impactTick:24,number:1,outcome:'pending' as const}};
describe('dedicated capture motion contract',()=>{
 it('validates every D1 state and samples the exact authoritative impact tick',()=>{
  for(const clip of Object.keys(BUG_NET_CLIP_TICKS)){
   const p=stepAnimationDriver(BUG_NET_DRIVER,createAnimationDriver(BUG_NET_DRIVER),{commands:[{seq:1,op:'play',state:clip},{seq:2,op:'seek',tick:24},{seq:3,op:'pause'}]}).playback;
   expect(p.state).toBe(clip);expect(p.paused).toBe(true);expect(p.clips[clip]!.cursorSubticks).toBe(Math.min(24,BUG_NET_CLIP_TICKS[clip as keyof typeof BUG_NET_CLIP_TICKS])*1000);
  }
 });
 it('uses dedicated armed/sneak clips and treats swing zero as idle',()=>{
  expect(bugMotionSample(sample,options).clip).toBe('idle');
  expect(bugMotionSample({...sample,equipped:true},options).clip).toBe('net-ready');
  expect(bugMotionSample({...sample,equipped:true},{...options,moving:true}).clip).toBe('net-walk');
  expect(bugMotionSample(sample,{...options,sneak:true,moving:true}).clip).toBe('crouch-walk-unarmed');
  expect(bugMotionSample({...sample,equipped:true},{...options,sneak:true}).clip).toBe('crouch');
  expect(bugMotionSample({...sample,swing:{...sample.swing,tick:24}},options)).toEqual({clip:'net-swing',tick:24});
 });
 it('keeps original bytes immutable and candidate matching recorded provenance',()=>{
  const sha=(path:string)=>createHash('sha256').update(readFileSync(fileURLToPath(new URL(path,import.meta.url)))).digest('hex');
  expect(sha('./public/art/traveler.glb')).toBe(motion.sourceSha256);
  expect(sha('./public/art/bug-net-v2.glb')).toBe(motion.candidateSha256);
 });
 it('bakes real sweep displacement and preserves the hand/net rigid relationship',()=>{
  const path=motion.trajectories['net-swing'];
  expect(Math.hypot(...path[10]!.mouthM.map((v,i)=>v-path[24]!.mouthM[i]!))).toBeGreaterThan(.65);
  for(const frame of path)expect(Math.hypot(...frame.mouthM.map((v,i)=>v-frame.gripM[i]!))).toBeCloseTo(.9,5);
  expect(path[24]!.mouthM).toEqual(motion.impact.mouthM);
 });
 it('preserves the real impact trajectory and changes head/net pose by outcome, not only clip name',()=>{
  for(let tick=0;tick<=42;tick++)expect(motion.trajectories['net-swing'][tick]!.mouthM).toEqual(prior.trajectories['net-swing'][tick]!.mouthM);
  const caught=motion.trajectories['net-caught'][8]!,empty=motion.trajectories['net-empty'][8]!;
  expect(Math.hypot(...caught.mouthM.map((v,i)=>v-empty.mouthM[i]!))).toBeGreaterThan(.5);
  expect(Math.hypot(...caught.headRotation.map((v,i)=>v-empty.headRotation[i]!))).toBeGreaterThan(.1);
  for(const name of['net-caught','net-empty'] as const){
   expect(Math.hypot(...motion.trajectories[name][0]!.mouthM.map((v,i)=>v-motion.trajectories['net-swing'][42]!.mouthM[i]!))).toBeLessThan(1e-8);
   expect(Math.hypot(...motion.trajectories[name][18]!.mouthM.map((v,i)=>v-motion.trajectories['net-ready'][0]!.mouthM[i]!))).toBeLessThan(1e-8);
  }
 });
 it('uses persistent swing outcome after a capture event becomes stored, only after follow-through',()=>{
  for(const[outcome,clip]of[['caught','net-caught'],['empty','net-empty']] as const){
   expect(bugMotionSample({...sample,swing:{...sample.swing,tick:41,outcome}},options)).toEqual({clip:'net-swing',tick:41});
   expect(bugMotionSample({...sample,swing:{...sample.swing,tick:42,outcome}},options)).toEqual({clip,tick:0});
   expect(bugMotionSample({...sample,swing:{...sample.swing,tick:60,outcome}},options)).toEqual({clip,tick:18});
  }
 });
});
