import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin=process.argv[2]??'http://127.0.0.1:23490';
await mkdir(new URL('./evidence/',import.meta.url),{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try {
 const page=await browser.newPage({viewport:{width:1440,height:810}});
 await page.route('**/appearance-preview/avatar-ui-assets/editor-*.js',async route=>{
  const response=await route.fetch();
  const source=await response.text();
  const anchor=';g.update(Q);for(const z';
  assert.equal(source.split(anchor).length,2);
  await route.fulfill({response,body:source.replace(anchor,';globalThis.fAuditTree=Q;g.update(Q);for(const z')});
 });
 await page.goto(origin);
 await page.getByRole('button',{name:'点击进入游戏',exact:true}).click();
 await page.locator('#entry[data-face-ready=true]').waitFor();
 const frame=await (await page.locator('#preview').elementHandle()).contentFrame();
 for(const [id,name] of [['head','头型'],['body','体型'],['face','脸部'],['hair','头发'],['colors','颜色'],['extras','配饰']]){
  await frame.getByRole('button',{name,exact:true}).click();
  await frame.locator('#appearance-'+id).waitFor();
  const tree=await frame.evaluate(()=>globalThis.fAuditTree);
  assert.equal(tree.id,'avatar-workbench');
  await writeFile(new URL('./evidence/tree-'+id+'.json',import.meta.url),JSON.stringify(tree,null,2)+'\n');
 }
}finally{await browser.close()}
