from pathlib import Path
import hashlib, json, shutil
root=Path(__file__).resolve().parent
source=root.parent/'game628-home-navigation-20261217/atelier/dist'
out=root/'dist'
if not out.exists():
    shutil.copytree(source,out)
def once(text,old,new):
    assert text.count(old)==1,old
    return text.replace(old,new)
meta=json.loads((source/'build-info.json').read_bytes())
assert meta['buildId']=='G628-ATELIER-678f84618495f2df'
assets=source/'assets'
town,=assets.glob('town-home-navigation*.js')
host=town.read_text()
surface=(root/'surfaces.mjs').read_text()
host="import {applyFurniture} from './surfaces.mjs';\n"+host
host=once(host,'updateReceivers(Yi,homeNight.level);','updateReceivers(Yi,homeNight.level);applyFurniture(Yi);')
night=(assets/'home-night.mjs').read_text()
night="import {crayonSurface} from './surfaces.mjs';\n"+night
night=once(night,"['r4-home-floor','r4-left-wall']","['r4-home-floor','r4-left-wall','r4-right-wall','r4-back-head','r4-back-right','r4-back-left']")
night=once(night,'    const layer = document.createElement',"""    crayonSurface(ctx,receivers[i].entity);
    if(!floor && receivers[i].entity!=='r4-left-wall'){
      texture.image=canvas;
      texture.needsUpdate=true;
      return;
    }
    const layer = document.createElement""")
room=(assets/'home-room.mjs').read_text()
room=once(room,"const make=(id,label,disabled=false)=>button('home-decor-'+id,label,'home-decor-'+id,disabled);","""const make=(id,label,disabled=false)=>{
      const node=button('home-decor-'+id,label,'home-decor-'+id,disabled);
      node.props.kind=id==='confirm'||id===this.id?'primary':'ghost';
      node.layout={minHeight:44,minWidth:label.length>1?62:44};
      return node;
    };""")
room=room.replace("this.notice||'选择家具'","this.notice||'选择家具'").replace("color:'text',size:13","color:'text',size:15,bold:true")
room=room.replace("direction:'column',align:'start',gap:5,padding:7","direction:'column',align:'center',gap:6,padding:7")
room=room.replace("make('back','向窗'", "make('back','↑'").replace("make('front','向门'", "make('front','↓'").replace("make('left','左'", "make('left','←'").replace("make('right','右'", "make('right','→'")
room=room.replace("gap:5},","gap:4},")
from integrate import yard, porch
host=yard(source,out,host,root)
host=once(host,'if(visibility)visibility.visible=xt&&!homeRoom.active;', '''if(visibility)visibility.visible=xt&&(!homeRoom.active||id==="home-suite-atelier");''')
porch(source,out)
changes={town.name:host,'home-night.mjs':night,'home-room.mjs':room,'surfaces.mjs':surface}
for name,data in changes.items():
    (out/'assets'/name).write_text(data)
meta['parent']=meta['buildId']
meta['fingerprint']=hashlib.sha256(''.join(changes.values()).encode()+b''.join((out/name).read_bytes() for name in ['world.json','art/yard.glb','art/street-facade-fit/rear-home.glb'])).hexdigest()
meta['buildId']='G628-HOME-LOCAL-'+meta['fingerprint'][:16]
(out/'build-info.json').write_text(json.dumps(meta))
print(meta['buildId'])
