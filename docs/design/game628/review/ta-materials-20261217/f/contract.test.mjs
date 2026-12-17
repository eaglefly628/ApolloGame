import assert from 'node:assert/strict';
import test from 'node:test';
import {surfaceFamily} from './f-profiles.mjs';
import {createFTheme,fIcon} from './f-ui.mjs';
import {createStyle} from './f-style.mjs';

test('local surfaces reuse families across storefront and furniture',()=>{
 assert.equal(surfaceFamily({key:'florist',name:'628 facade gold plaster'}),'plaster');
 assert.equal(surfaceFamily({key:'home-sun-clock-cabinet',name:'v5_warm_oak'}),'wood');
 assert.equal(surfaceFamily({entity:'r4-home-floor',name:''}),'wood');
 assert.equal(surfaceFamily({key:'k-bakery-cream-awning-lod0-v1r2',name:'K_matte_woven_canvas'}),'cloth');
});

test('background, face and sign protection wins over hints',()=>{
 for(const identifiers of [
  {key:'g628-rear-horizon',name:'wood'},
  {entity:'player',name:'cotton'},
  {key:'florist',name:'florist glass'},
  {key:'bakery-main',name:'blackboard'},
  {key:'bakery-main',node:'price-tag',name:'warm wood'},
 ]){
  assert.equal(surfaceFamily({...identifiers,hint:'wood'}),null);
 }
 assert.deepEqual(createStyle().stats(),{meshes:0,baseMaterials:0,hulls:0,families:{},keys:[]});
});

test('paper theme preserves the caller font and other starter tokens',()=>{
 const starter={fontUi:'system-ui',buttonSkins:{primary:{skin:'original'}}};
 const result=createFTheme(starter);
 assert.equal(result.fontUi,starter.fontUi);
 assert.deepEqual(result.buttonSkins,starter.buttonSkins);
 assert.equal(fIcon.minTouchTarget,44);
 assert.match(result.panelTexture,/radial-gradient/);
});
