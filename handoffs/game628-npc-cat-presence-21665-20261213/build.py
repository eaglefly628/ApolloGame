from pathlib import Path
import hashlib,json,re,shutil
HERE=Path(__file__).resolve().parent
BASE=HERE.parent/'game628-bakery-art-match-20261213/dist/G628-BAKERY-BREAKFAST-6d078c861e9a55b2'
ROOT=HERE.parent.parent
sha=lambda data:hashlib.sha256(data).hexdigest()
def hashes(root):return {p.relative_to(root).as_posix():sha(p.read_bytes()) for p in sorted(root.rglob('*')) if p.is_file() and p.name!='build-info.json'}
def fingerprint(rows):return sha(json.dumps(rows,sort_keys=True).encode())
def once(s,a,b):
 assert s.count(a)==1,(a,s.count(a))
 return s.replace(a,b)
parent=json.loads((BASE/'build-info.json').read_text());before=hashes(BASE)
assert fingerprint(before)==parent['fingerprint']
stage=HERE/'stage';assert not stage.exists();shutil.copytree(BASE,stage)
play=(stage/'play.html').read_text();host,=re.findall('src="/assets/(town-[^"]+\\.js)"',play)
original=(stage/'assets'/host).read_text();active=original
# Existing logical place IDs, resolved against actual current shop geometry.
places={'fruit-stall':{'x':6,'z':1.5,'area':'front'},'grocery':{'x':16,'z':1.5,'area':'front'},'flower-shop':{'x':55.62,'z':1.5,'area':'front'}}
active=once(active,'Ya=Kk,qs=', 'Ya=Object.assign(Kk,'+json.dumps(places,separators=(',',':'))+'),qs=')
# Preserve arrival order, start presentation timeout when this view can admit it.
active=once(active,'this.wait.set(y,{minute:Math.min(t,M.arrive),place:M.place})','this.wait.set(y,{minute:Math.min(t,M.arrive),queuedAt:t,place:M.place})')
active=once(active,'t-M.minute>=Sa.waitingEntranceTimeoutTownMinutes','t-(M.queuedAt??M.minute)>=Sa.waitingEntranceTimeoutTownMinutes')
# Use the original renderer's lens gate for presentation candidates. The broad
# neighborhood remains intact for route/lease continuity and incoming paths.
active=once(active,'this.probe?Object.hasOwn(this.probe.candidates,y):this.relevant(M.point)','this.probe?Object.hasOwn(this.probe.candidates,y):this.relevant(M.point)&&(this.morning.room||jn(As(M.point),1.65))')
# A presentation episode ends outside relevance. Do not revive an expired wait
# every tick, and do not touch logical history, leases, departures or dialogue.
episode='const episodeKeys=new Set(f.map(([id,stay])=>id+"|"+stay.place));for(const[id,wait]of this.wait)if(!episodeKeys.has(id+"|"+wait.place))this.wait.delete(id);for(const key of this.expired)if(!episodeKeys.has(key))this.expired.delete(key);'
active=once(active,'for(const[y,M]of f)this.leases.has(y)',episode+'for(const[y,M]of f)this.leases.has(y)')
active=once(active,'g628ArmStates.set(Yi,',(HERE/'presence-read-port.js').read_text()+'\ng628ArmStates.set(Yi,')
physics,=set(re.findall(r'physics-[a-zA-Z0-9_-]+\.js',active));tag=sha(active.encode())[:12];newhost='town-npc-presence-'+tag+'.js';newphysics='physics-npc-presence-'+tag+'.js'
(stage/'assets'/newhost).write_text(active.replace(physics,newphysics))
(stage/'assets'/newphysics).write_text(once((stage/'assets'/physics).read_text(),host,newhost))
(stage/'play.html').write_text(once(play,host,newhost))
# The original streamer owns loading, unique namespaced entities and release.
cats=json.loads((HERE/'cat-restore.json').read_text());stream=json.loads((stage/'stream-index.json').read_text());chunk=json.loads((stage/'blocks/town-block-03.json').read_text())
for key,value in cats['streamIndex']['assetsAdd'].items():
 assert key not in stream['assets'];stream['assets'][key]=value
section,=[c for c in stream['chunks'] if c['id']=='town-block-03']
for key in cats['streamIndex']['chunks'][0]['modelsAdd']:
 assert key not in section['models'];section['models'].append(key)
for key,value in cats['chunk']['entitiesAdd'].items():
 assert key not in chunk['entities'];chunk['entities'][key]=value
for key in cats['chunk']['frontVisualAdd']:
 assert key not in chunk['frontVisual'];chunk['frontVisual'].append(key)
for f in cats['assetCopiesPlanned']:
 data=(ROOT/f['source']).read_bytes();assert len(data)==f['bytes'] and sha(data)==f['sha256']
 target=stage/f['target'];target.parent.mkdir(parents=True,exist_ok=True);assert not target.exists();target.write_bytes(data)
(stage/'stream-index.json').write_text(json.dumps(stream,ensure_ascii=False,indent=2)+'\n')
(stage/'blocks/town-block-03.json').write_text(json.dumps(chunk,ensure_ascii=False,separators=(',',':'))+'\n')
(stage/'cat-assets.asset-index.json').write_bytes((HERE/'cat-assets.asset-index.json').read_bytes())
after=hashes(stage);fp=fingerprint(after);build='G628-NPC-CATS-'+fp[:16]
meta={**parent,'buildId':build,'fingerprint':fp,'presenceParent':parent['buildId'],'presenceRecovery':{'places':places,'queueTimeoutMinutes':12,'maxNpc':5,'reservedPriority':2,'catAssetsBytes':sum(f['bytes'] for f in cats['assetCopiesPlanned']),'cats':3,'cameraChanged':False,'uiChanged':False,'saveChanged':False}}
(stage/'build-info.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
out=HERE/'dist'/build;out.parent.mkdir(exist_ok=True);assert not out.exists();stage.rename(out)
delta={k:{'before':before.get(k),'after':v,'bytes':(out/k).stat().st_size} for k,v in after.items() if before.get(k)!=v}
(HERE/'increment.json').write_text(json.dumps({'parent':parent['buildId'],'parentFingerprint':parent['fingerprint'],'build':build,'fingerprint':fp,'files':delta},indent=2)+'\n');print(out,flush=True)
