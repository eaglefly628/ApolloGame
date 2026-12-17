import{describe,it,expect}from'vitest';
import{readFileSync}from'node:fs';import{createHash}from'node:crypto';import{fileURLToPath}from'node:url';
import{parseAssetIndex}from'../../../src/assets/asset-index.js';
const here=fileURLToPath(new URL('./',import.meta.url));
const json=(name:string)=>JSON.parse(readFileSync(here+name,'utf8'));
const digest=(path:string)=>createHash('sha256').update(readFileSync(path)).digest('hex');
describe('dedicated garden asset handoff',()=>{
 it('consumes the standard local index and binds every static model key locally',()=>{
  const index=json('index.json');expect(()=>parseAssetIndex(index)).not.toThrow();const keys=new Set(index.assets.map((a:any)=>a.id));
  for(const asset of index.assets)expect(asset.path).toMatch(/^\/art\/garden\//);
  for(const components of Object.values(json('scene.json').entities) as any[])if(components.Model3D)expect(keys.has(components.Model3D.modelKey)).toBe(true);
 });
 it('ships actual matching GLB bytes and embeds every model image without external paths',()=>{
  const asset=json('index.json').assets[0],path=here+'../public'+asset.path,bytes=readFileSync(path);
  expect(digest(path)).toBe(asset.provenance.sha256);expect(bytes.length).toBe(asset.provenance.bytes);expect(bytes.readUInt32LE(0)).toBe(0x46546c67);
  const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString());
  for(const image of doc.images??[]){expect(typeof image.bufferView).toBe('number');expect(image.uri).toBeUndefined();}
 });
 it('matches the native player collision pair and retains explicit geometric heights',()=>{
  const c=json('collision.json');for(const components of Object.values(c.entities) as any[]){expect(components.Shape.category).toBe(2);expect(components.Shape.mask).toBe(1);expect(components.Mass.value).toBe(0);}
  expect(c.netOccluders.some((o:any)=>o.id.includes('living-tree'))).toBe(true);expect(c.netOccluders.some((o:any)=>o.id.includes('beetle-surface-leader'))).toBe(true);
  for(const box of c.geometry){expect(box.maxY).toBe(box.height);expect(box.minY).toBe(0);expect(box.maxX).toBeGreaterThan(box.minX);expect(box.maxZ).toBeGreaterThan(box.minZ);}
 });
 it('keeps the frozen geometry input independent from visual iteration',()=>{
  expect(digest(here+'anchors.json')).toBe('570870ab423010d46ab02f8309a50eb5f1fb983e04f3d08aa0769abc080aa5ef');
  expect(digest(here+'collision.json')).toBe('8598dcbd8caee1e745253c2d0a333a5e8b440f8c5390582db9149f620e0771e7');
 });
 it('uses a fresh final-GLB surface/ring/route report, not a prior artifact report',()=>{
  const index=json('index.json'),r=json('geometry-check-v5r3.json');expect(r.asset.sha256).toBe(index.assets[0].provenance.sha256);expect(r.passed).toBe(true);
  expect(r.measured.barkSampleSurfaceErrorM).toBeLessThan(1e-5);expect(r.measured.netRing.conservativeTubeClearanceLowerBoundM).toBeGreaterThan(.02);
  expect(r.asset.meshNodes).toBeLessThanOrEqual(50);expect(r.asset.triangles).toBeLessThan(700000);
 });
 it.skip('rebuild-only: source originals remain with art owner; leaves all imported project source assets unchanged',()=>{
  for(const source of json('source-provenance.json').sources){expect(digest(source.source)).toBe(source.sha256);}
 });
});

it.skip('rebuild-only: generator and leaf reports remain with art owner; preserves whole closed green leaves after glTF seam welding',()=>{
 const r=json('leaf-library-final.json');expect(r.greenPoolActualFaceMaterials.every((m:string)=>m.startsWith('deep_leaf_green'))).toBe(true);expect(r.passed).toBe(true);expect(r.restoredWholeLeafCount).toBe(64);expect(r.generatorSha256).toBe(digest(here+'build_garden.py'));
 for(const leaf of r.leaves){expect(leaf.triangles).toBe(56);expect(leaf.boundaryEdges).toBe(0);expect(leaf.nonManifoldEdges).toBe(0);}
});
