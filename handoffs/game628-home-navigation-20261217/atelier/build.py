from pathlib import Path
import json,hashlib,re
root=Path(__file__).resolve().parent
parent=root.parent/'suite/dist'
out=root/'dist'
def read(name):
    return json.loads((parent/name).read_bytes())
def write(name,value):
    (out/name).write_text(json.dumps(value,ensure_ascii=False))
def digest(data):
    return hashlib.sha256(data).hexdigest()
world=read('world.json')
scene=world['entities']
assets=read('stream-index.json')
town,=(parent/'assets').glob('town-home-navigation*.js')
module=(root/'receivers.mjs').read_bytes()
(out/'assets/receivers.mjs').write_bytes(module)
host='import {updateReceivers} from "./receivers.mjs?v='+digest(module)[:12]+'";\n'+town.read_text()
def install(name,file):
    data=file.read_bytes()
    key='home-suite-'+name
    path='art/'+name+'-'+digest(data)[:12]+'.glb'
    (out/path).write_bytes(data)
    assets['assets'][key]=dict(kind='model',src='/'+path,bytes=len(data))
    return key
for name,x,z in [('atelier',0,0),('pocket',46.5,-60.1)]:
    key=install(name,root/(name+'.glb'))
    scene[key]=dict(Transform3D=dict(x=x,y=0,z=z),Model3D=dict(modelKey=key,scale=1),Visibility=dict(visible=False))
for name, folder in [('bath','ta-bath'), ('pine-bed','k-bed')]:
    path=root/folder/('bath-light.glb' if name=='bath' else 'pine-bed.glb')
    if path.exists():
        install(name,path)
room=read('room-presentation.json')
lights=room['lights']
lights.pop('home-stool-window-accent')
room['homeNight']['lights'].pop('home-stool-window-accent')
lights['ambient']['intensity']=.92
lights['room-fill']['intensity']=.81
lights['sun'].update(color=0xffcf83,intensity=1.19)
for name,x,y,z,strength,radius in [
        ('vanity',45.79,2.12,-62.68,3.4,2.73),
        ('dresser',46.95,1.31,-64.11,1.22,1.58)]:
    lights[name]=dict(kind='point',x=x,y=y,z=z,color=0xffbb69,
                      intensity=strength,range=radius,decay=2,castShadow=False)
# Only fixed geometry belongs in the floor bake. The table and stool move.
night=(parent/'assets/home-night.mjs').read_text()
shadow='''    if (floor) {
      ctx.save();
      ctx.translate(819,752);
      ctx.scale(1.9,1);
      const contact=ctx.createRadialGradient(0,0,20,0,0,110);
      contact.addColorStop(0,'rgba(66,25,9,.70)');
      contact.addColorStop(.61,'rgba(87,36,16,.43)');
      contact.addColorStop(1,'rgba(92,40,18,0)');
      ctx.fillStyle=contact;
      ctx.fillRect(-110,-110,220,220);
      ctx.restore();
    }
'''
night=night.replace('    const layer = document.createElement',shadow+'    const layer = document.createElement')
(out/'assets/home-night.mjs').write_text(night)
host=host.replace('./home-night.mjs"', './home-night.mjs?v='+digest(night.encode())[:12]+'"')
write('room-presentation.json',room)
host=host.replace('/room-presentation.json"', '/room-presentation.json?v='+digest((out/'room-presentation.json').read_bytes())[:12]+'"')
for name,x,z,w,d in [
        ('bed',51.71,-59.99,2.35,1.36), ('tub',44.84,-64,2.08,1.44),
        ('toilet',44.28,-60.96,.99,.79), ('basin',46.08,-62.69,1.02,1.45)]:
    scene['r4-ao-'+name]=dict(Transform3D=dict(x=x,y=0,z=z),Visibility=dict(visible=False),
        Decal3D=dict(kind='blob',width=w,height=d,y=.014,color=0x4f230d,opacity=.68))

# Reuse the host visibility pass, including placement mode and travel.
pattern=r'for\(const id of (\["home-suite-bath".*?\])\)\{const visibility='
match=re.search(pattern,host)
ids=json.loads(match.group(1))
for name in ids.copy():
    if name.startswith(('r4-entry-front','r4-entry-yard-')) and not name.endswith(('post','jamb','sill','header','cap','end','rail','crown')):
        ids.remove(name)
        del scene[name]
ids.extend(key for key in scene if key.startswith('r4-ao-'))
ids+=['home-suite-atelier','home-suite-pocket']
host=host.replace(match.group(1),json.dumps(ids))
scene.pop('r4-v5-painting')
door="""
if (xt) {
  updateReceivers(Yi,homeNight.level);
  const door = te.getComponent('home-suite-pocket','Transform3D');
  const approach = Math.max(Math.abs(q.x-46.5), Math.abs(q.y+60.1)-.48);
  const open = Math.min(1,Math.max(0,(1.44-approach)/.9));
  door.z = -60.1 - 1.36*open*open*(3-2*open);
}
"""
hook='homeNav.camera(oe,xt,q,homeRoom.active,V.camera);'
assert host.count(hook)==1
host=host.replace(hook,hook+door)
write('world.json',world)
write('stream-index.json',assets)
for filename in ('stream-index.json','world.json'):
    host=re.sub('/'+re.escape(filename)+r'\?[^"]+', '/'+filename+'?v='+digest((out/filename).read_bytes())[:16],host)
(out/'assets'/town.name).write_text(host)
meta=read('build-info.json')
meta['parent']=meta['buildId']
meta['fingerprint']=digest(host.encode())
meta['buildId']='G628-ATELIER-'+meta['fingerprint'][:16]
write('build-info.json',meta)
print(meta['buildId'])
