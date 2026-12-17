import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({channel:'chrome',args:[...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),'--enable-unsafe-swiftshader']});
const url='http://127.0.0.1:19074/';
try {
  const page=await browser.newPage();
  page.on('pageerror', error => console.error(error));
  await page.route(url+'__headqa',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><script src="/__headqa.js"></script>'}));
  const bundle=await readFile('evidence/head-qa.bundle.js');
  await page.route(url+'__headqa.js',route=>route.fulfill({contentType:'text/javascript',body:bundle}));
  await page.goto(url+'__headqa');
  const {images,fit,partNames}=await page.evaluate(()=>window.renderHeadBank());
  await mkdir('evidence/angles',{recursive:true});
  for(const {starter,shape,mode,angle,image} of images) await writeFile(
    `evidence/angles/${starter}-${shape}-${mode}-${angle}.${mode==='outline'?'png':'jpg'}`,
    Buffer.from(image.split(',')[1],'base64'));
  await writeFile('evidence/fit.json',JSON.stringify(fit,null,2)+'\n');
  await writeFile('evidence/head-node-names.json', JSON.stringify(partNames,null,2)+'\n');
  const bodies=await page.evaluate(()=>window.measureBodies());
  await writeFile('evidence/body-envelopes.json',JSON.stringify({units:'meters at Model3D scale 1',source:'formal avatar assets',bodies},null,2)+'\n');
  console.log(`${images.length} rendered views; ${fit.length} neutral head fit measurements; ${bodies.length} rig envelopes`);
} finally {await browser.close();}
