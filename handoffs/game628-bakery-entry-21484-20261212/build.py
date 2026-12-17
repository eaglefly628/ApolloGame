from pathlib import Path
import hashlib,json,re,shutil
HERE=Path(__file__).resolve().parent
BASE=HERE.parent/'game628-runtime-art-match-20261212/dist/G628-AWNING-BOARD-e3ba2ffc00b978f9'
sha=lambda data:hashlib.sha256(data).hexdigest()
def hashes(root):return {p.relative_to(root).as_posix():sha(p.read_bytes()) for p in sorted(root.rglob('*')) if p.is_file() and p.name!='build-info.json'}
def fingerprint(rows):return sha(json.dumps(rows,sort_keys=True).encode())
def once(s,a,b):assert s.count(a)==1,(a,s.count(a));return s.replace(a,b)
parent=json.loads((BASE/'build-info.json').read_text());before=hashes(BASE);assert fingerprint(before)==parent['fingerprint']
stage=HERE/'stage';assert not stage.exists();shutil.copytree(BASE,stage)
play=(stage/'play.html').read_text();host,=re.findall('src="/assets/(town-[^"]+\\.js)"',play)
original=(stage/'assets'/host).read_text();port=(HERE/'bakery-read-port.js').read_text();active=once(original,'g628ArmStates.set(Yi,',port+'\ng628ArmStates.set(Yi,')
physics,=set(re.findall('physics-[a-zA-Z0-9_-]+\\.js',active));tag=sha(active.encode())[:12];newhost='town-bakery-entry-'+tag+'.js';newphysics='physics-bakery-entry-'+tag+'.js'
(stage/'assets'/newhost).write_text(active.replace(physics,newphysics));(stage/'assets'/newphysics).write_text(once((stage/'assets'/physics).read_text(),host,newhost));(stage/'play.html').write_text(once(play,host,newhost))
after=hashes(stage);fp=fingerprint(after);build='G628-BAKERY-ENTRY-'+fp[:16];meta={**parent,'buildId':build,'fingerprint':fp,'bakeryEntryParent':parent['buildId'],'bakeryEntryReadPort':{'name':'window.bakeryInteraction','sourceSha256':sha(port.encode()),'readOnly':True,'businessLogicChanged':False,'assetsChanged':False,'saveSchemaChanged':False}}
(stage/'build-info.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');out=HERE/'dist'/build;out.parent.mkdir(exist_ok=True);assert not out.exists();stage.rename(out)
delta={k:{'before':before.get(k),'after':v} for k,v in after.items() if before.get(k)!=v};assert len(delta)==3 and set(delta)=={'play.html','assets/'+newhost,'assets/'+newphysics}
(HERE/'increment.json').write_text(json.dumps({'parent':parent['buildId'],'parentFingerprint':parent['fingerprint'],'build':build,'fingerprint':fp,'files':delta},indent=2)+'\n');print(out)
