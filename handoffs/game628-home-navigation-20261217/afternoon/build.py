from pathlib import Path
import json,hashlib
base=Path(__file__).resolve().parent
source=base.parent/'dist'
out=base/'dist'
module=(base/'afternoon.mjs').read_text()
night=(source/'assets/home-night.mjs').read_text()
night=module+night.replace('    if (!this.config) return;', '''    if (!this.config) return;
    if (inside && !this.baked) this.baked = bakeAfternoon(renderer, this.config.surfaces);''')
(out/'assets/home-night.mjs').write_text(night)
room=json.loads((source/'room-presentation.json').read_text())
room['lights']['home-table-window-accent'].update(intensity=9.1,range=1.65,angle=.51)
room['lights']['home-stool-window-accent']['intensity']=.44
room['lights']['ambient']['intensity']=1.15
room['lights']['sun']['intensity']=1.04
world=json.loads((source/'world.json').read_text())
for name in ['table','stool','cabinet']:
    shadow=world['entities']['r4-'+name+'-shadow']['Decal3D']
    shadow['opacity']=min(.59,shadow['opacity']*1.65)
for filename,data in [('room-presentation.json',room),('world.json',world)]:
    (out/filename).write_text(json.dumps(data,ensure_ascii=False))
meta=json.loads((source/'build-info.json').read_text())
meta['homeNavParent']=meta['buildId']
meta['fingerprint']=hashlib.sha256((night+json.dumps(room)+json.dumps(world)).encode()).hexdigest()
meta['buildId']='G628-AFTERNOON-'+meta['fingerprint'][:16]
(out/'build-info.json').write_text(json.dumps(meta))
print(meta['buildId'])
