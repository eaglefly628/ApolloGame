from pathlib import Path
import json,hashlib,re,shutil,sys,subprocess
HERE=Path(__file__).resolve().parent;ROOT=HERE.parent.parent
BASE=ROOT/'handoffs/game628-runtime-art-match-20261212/dist/G628-TOWN-LIGHT-CUFF-175e83452d6c1f3b'
sha=lambda b:hashlib.sha256(b).hexdigest()
def files(root):return {p.relative_to(root).as_posix():sha(p.read_bytes()) for p in sorted(root.rglob('*')) if p.is_file() and p.name!='build-info.json'}
def fingerprint(root):return sha(json.dumps(files(root),sort_keys=True).encode())
def once(s,a,b):assert s.count(a)==1,a;return s.replace(a,b)
meta=json.loads((BASE/'build-info.json').read_text());assert fingerprint(BASE)==meta['fingerprint']
subprocess.run(['node',str(HERE/'build-addon.mjs')],check=True)
out=HERE/'stage';assert not out.exists(),'Existing stage is kept; choose a fresh candidate or remove only your known generated stage'
shutil.copytree(BASE,out)
source=ROOT/'handoffs/game628-bicycle-20261126/bicycle.glb';assert sha(source.read_bytes())=='8a9e546f78030c5098bba9c77404b0747f33e66b176664c85545affe73708786'
(out/'art/rideable').mkdir(parents=True,exist_ok=True);shutil.copy2(source,out/'art/rideable/bicycle.glb');shutil.copy2(HERE/'transport.bundle.mjs',out/'assets/transport.bundle.mjs')
world=json.loads((out/'world.json').read_text());e=world['entities'];assert 'shop-bicycle' not in e
position=lambda x,z:{'x':x,'y':z,'rotation':0,'scaleX':1,'scaleY':1}
e['shop-bicycle']={'Transform':position(100.6,2.2),'Transform3D':{'x':100.6,'y':0,'z':2.2,'rotY':3.141592653589793},'Model3D':{'modelKey':'baked-rideable-bicycle','scale':1},'Shape':{'kind':'circle','radius':.39,'category':2,'mask':1}}
e['shop-bicycle-guide']={'Transform':position(100.6,2.2)}
(out/'world.json').write_text(json.dumps(world,ensure_ascii=False,separators=(',',':'))+'\n')
name,=re.findall('src="/assets/(town-[^"]+\\.js)"',(out/'play.html').read_text());t=(out/'assets'/name).read_text();t='import {installTransport,registerRideAssets,drawTransport} from "./transport.bundle.mjs";\n'+t
# Extend only the existing game's closed world-prompt slot data; no new UI controls.
slots=json.loads((HERE/'street-slots.json').read_text())
extra=','.join(json.dumps(k)+':'+json.dumps(v,separators=(',',':')) for k,v in slots.items())
t=once(t,'boarding:{x:68,y:24}},Lu=', 'boarding:{x:68,y:24},'+extra+'},Lu=')
# Own queued actions survive only soft save-busy; original modal/bus guards still cancel.
t=once(t,'function Wt(F){if(g&&','function Wt(F){if(F?.startsWith("transport-bicycle-"))return transport?.action(F);if(g&&')
# Bind the original movement capability and small host ports, without changing camera expressions.
t=once(t,'m&&dt.register(m.asset),await Promise.all([b,"town-bus"','m&&dt.register(m.asset),registerRideAssets(dt),await Promise.all([b,"baked-rideable-bicycle","town-bus"')
t=once(t,'const re={KeyW:', 'let transport;const re={KeyW:')
t=once(t,'return z==null||z.update(!!(Ce.dx||Ce.dy)),[{playerId:"p1",tick:F,move:Ce}]','return z==null||z.update(!transport?.mounted&&!!(Ce.dx||Ce.dy)),transport?transport.commands([{playerId:"p1",tick:F,move:Ce}]):[{playerId:"p1",tick:F,move:Ce}]')
t=once(t,'me.attachRenderer(Yi,Mt);function Sn(F){','me.attachRenderer(Yi,Mt);transport=installTransport(te,Yi,{place:()=>ne.place,blocked:()=>Y()||!!h||document.documentElement.dataset.pauseOverlay==="true",saving:()=>I.busy(),bus:()=>({aboard:d?.id,crossing:u?.kind,trip:Ue.trip}),refresh:()=>ge()});function Sn(F){if(transport?.mounted)return;')
t=once(t,'const F=[];for(const{key:Oe,label:Qe}of ne.actions())','const F=[...(transport?.prompts()??[])];if(transport?.mounted)return F;for(const{key:Oe,label:Qe}of ne.actions())')
t=once(t,'const Ee=ae.action;return Ee.startsWith("case-talk-")','const Ee=ae.action;if(transport?.action(Ee))return true;return Ee.startsWith("case-talk-")')
t=once(t,'const jp=F=>{if(!(e.open||G||pe.matches))','const jp=F=>{if(transport?.key(F))return;if(!(e.open||G||pe.matches))')
t=once(t,'he==null||he.update(ae*1e3),Ee>0','he==null||he.update(ae*1e3),transport?.afterFrame(),Ee>0')
t=once(t,'try { ((post)=>post?', 'let restoreRide;try { restoreRide=drawTransport(this); ((post)=>post?')
t=once(t,'finally { restore?.(); }','finally { restoreRide?.();restore?.(); }')
t=once(t,'g628ArmStates.set(Yi,','Object.defineProperty(window,"transportState",{value:()=>transport.read()});Object.defineProperty(window,"transportUiTree",{value:()=>structuredClone(Dt())});g628ArmStates.set(Yi,')
t=once(t,'Kv(),me.stop(),de.dispose()', 'Kv(),transport?.dispose(),me.stop(),de.dispose()')
# Keep Vite's circular lazy physics import paired after changing the main module filename.
phys,=set(re.findall('physics-[a-zA-Z0-9_-]+\\.js',t));tag=sha(t.encode())[:12];host='town-transport-'+tag+'.js';newphys='physics-transport-'+tag+'.js'
(out/'assets'/host).write_text(t.replace(phys,newphys));(out/'assets'/newphys).write_text(once((out/'assets'/phys).read_text(),name,host));p=out/'play.html';p.write_text(once(p.read_text(),name,host))
fp=fingerprint(out);build='G628-TRANSPORT-R1-'+fp[:16];meta.update(buildId=build,fingerprint=fp,transportParent=BASE.name,transportIncrement={'controller':'game628-bicycle-20261126','modelSha256':sha(source.read_bytes()),'entityId':'player','capability':'t2-steering','addedState':'window.transportState (read only)','cameraChanged':False,'animationResourcesChanged':False,'saveChanged':False})
(out/'build-info.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n');dest=HERE/'dist'/build;dest.parent.mkdir(exist_ok=True);assert not dest.exists();out.rename(dest)
before=files(BASE);after=files(dest);delta={k:{'before':before.get(k),'after':v} for k,v in after.items() if before.get(k)!=v};(HERE/'increment.json').write_text(json.dumps({'parent':BASE.name,'parentFingerprint':json.loads((BASE/'build-info.json').read_text())['fingerprint'],'build':build,'fingerprint':fp,'files':delta},indent=2)+'\n');print(dest)
