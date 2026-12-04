import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';

const preview=process.argv[2]??readFileSync('.preview-root','utf8').trim();
const asset=join(preview,'site/appearance-preview/art/face-studio-20261120');
const motion=JSON.parse(readFileSync('street-motion.json'));
const jog=motion.animations.find(a=>a.name==='run');
assert.ok(jog);
assert.equal(jog.channels.length,66);
const report=[];
for(const body of ['0010','0110','0210']){
  const doc=JSON.parse(readFileSync(join(asset,`avatar-${body}.gltf`)));
  const indices=new Map(doc.nodes.map((node,i)=>[node.name,i]));
  const isChild=(child,parent)=>doc.nodes[indices.get(parent)].children?.includes(indices.get(child));
  assert.ok(jog.channels.every(c=>indices.has(c.target.node)));
  assert.ok(doc.animations.some(a=>a.name==='walk'));
  assert.ok(doc.animations.some(a=>a.name==='idle'));
  for(const foot of ['Left','Right']){
    assert.ok(isChild(foot+'Foot',foot+'LowerLeg'));
    assert.ok(isChild(foot+'LowerLeg',foot+'UpperLeg'));
    assert.ok(isChild(foot+'-sole',foot+'Foot'));
  }
  report.push({body,runTracks:jog.channels.length,existingClips:doc.animations.map(c=>c.name)});
}
mkdirSync('evidence',{recursive:true});
writeFileSync('evidence/rig.json',JSON.stringify(report,null,2)+'\n');
