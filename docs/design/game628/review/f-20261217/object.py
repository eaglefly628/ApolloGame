from pathlib import Path
import hashlib,json
import shutil,sys
root=Path(sys.argv[1])
out=Path(sys.argv[2])
shutil.copytree(sys.argv[1],out)
def patch(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b)
host='assets/town-home-navigation-0cd86b8c363b.js'
s=(root/host).read_text()
s=s[:s.index('function waxDraw(')]+s[s.index('const rangeArt = new Image();'):]
s=patch(s,'if(fWaxMode()==="legacy")waxDraw(this.gl,Yt,Ht,gc);else window.waxDirty=false;', 'window.waxDirty=false;')
s=patch(s,'let waxState;','')
s=s[:s.index('let fWaxLegacy=false;')]+'''function fWaxMode(){return window.waxOn?"material":"native";}
window.fTA=Object.freeze({mode:fWaxMode,stats:()=>fWaxStyle.stats(),setMode(mode){
 if(!["native","material"].includes(mode))throw Error("Surface materials only");
 window.waxOn=mode==="material";window.waxDirty=true;
}});
''' +s[s.index('const fWaxMaterials ='):]
assert 'waxDraw(' not in s and 'fWaxLegacy' not in s and 'fWaxPoint = position' in s
(out/host).write_text(s)
p='assets/f-style.mjs'
a=(root/p).read_text()
a=patch(a,'function decorate(base, family)', 'function decorate(base, family, owner)')
a=patch(a,'uniform float fWaxScale;', 'uniform float fWaxScale;uniform vec2 fOrigin;')
a=patch(a,'*fUV)*fWaxScale;', '*fUV)*fWaxScale+fOrigin;')
a=patch(a,'const f=families[family];','''const f=families[family];
  const seed=[...owner].reduce((n,k)=>Math.imul(n^k.charCodeAt(0),16777619)>>>0,2166136261);
  const origin=owner?[(seed&1023)*.03,((seed>>>10)&1023)*.03]:[0,0];''')
a=patch(a,'fWaxHue:{value:f.hue}', 'fOrigin:{value:origin},fWaxHue:{value:f.hue}')
a=patch(a,'function lease(base,family) {','function lease(base,family,owner) {const slot=family+"|"+owner;')
a=a.replace('bucket.get(family)','bucket.get(slot)').replace('bucket.set(family,item={material:decorate(base,family)','bucket.set(slot,item={material:decorate(base,family,owner)').replace('return {base,family,item};','return {base,family,item,slot,owner};').replace('const {base,family,item} of','const {base,slot,item} of').replace('bucket.delete(family)','bucket.delete(slot)')
a=patch(a,'const family=surfaceFamily(','''const resident=/^resident-/.test(entity);
      const textile=resident&&/^(shirt-body|apron-(front|pocket)|cap-.*|trouser-seat|.*-(sleeve|thigh|calf|knee|shoe))$/.test(mesh.name);
      const family=textile?'cloth':surfaceFamily(''')
a=patch(a,'const token=lease(base,family);',"const token=lease(base,family,textile?entity:'');")
a=patch(a,'return {meshes:tracked.size',"""const people={};
      for(const {leases} of tracked.values())for(const {owner} of leases)if(owner)people[owner]=(people[owner]||0)+1;
      return {people,meshes:tracked.size""")
(out/p).write_text(a)
info=json.loads((root/'build-info.json').read_text())
info['surfaceParent']=info['buildId']
info['fingerprint']=hashlib.sha256((s+a).encode()).hexdigest()
info['buildId']='G628-F-OBJECT-'+info['fingerprint'][:16]
(out/'build-info.json').write_text(json.dumps(info))
print(info['buildId'])
