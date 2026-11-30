import {it,expect} from 'vitest';
import fs from 'node:fs';
const candidate=JSON.parse(fs.readFileSync(new URL('./candidate-profile.json',import.meta.url),'utf8'));
const baseline=JSON.parse(fs.readFileSync(new URL('./baseline-profile.json',import.meta.url),'utf8'));
it('retains stable candidate settings and finite body data',()=>{
 expect(candidate.cloth.bendCompliance).toBe(.028);
 for(const body of Object.values(candidate.body) as any[]){
  for(const name of ['normal','low'])expect(body.qualityByTier[name].iterations).toBe(8);
  expect(body.qualityByTier.off).toBeNull();
 }
 const finite=(v:any):void=>{if(typeof v==='number')expect(Number.isFinite(v)).toBe(true);else if(v&&typeof v==='object')Object.values(v).forEach(finite);};finite(candidate);finite(baseline);
});
it('keeps body fits unchanged except iterations and points at the tracked contract',()=>{
 const strip=(v:any):any=>Array.isArray(v)?v.map(strip):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>k!=='iterations').map(([k,val])=>[k,strip(val)])):v;
 expect(strip(candidate.body)).toEqual(strip(baseline.body));
 for(const p of [candidate,baseline]){
  expect(p.canonicalContract.path).toBe('handoffs/game628-cape-runtime-engine-20261120/CONTRACT.json');
  expect(fs.existsSync(new URL('../../game628-cape-runtime-engine-20261120/CONTRACT.json',import.meta.url))).toBe(true);
 }
});
