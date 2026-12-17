"""Compose room-only data and checked host hooks onto the 21665 parent."""
import argparse
import copy
import hashlib
import json
import re
import shutil
from pathlib import Path

HERE=Path(__file__).resolve().parent
PARENT=HERE.parent/'game628-bakery-art-match-20261213/dist/G628-BAKERY-BREAKFAST-6d078c861e9a55b2'
YARD=HERE.parent/'game628-home-yard-live-20261207/dist'
PARENT_ID='G628-BAKERY-BREAKFAST-6d078c861e9a55b2'
PARENT_SHA='6d078c861e9a55b2fc9e453d9877f9fe83c0b4d00b1775cd119a70e1cb12efd0'


def sha(data): return hashlib.sha256(data).hexdigest()
def read(path): return json.loads(path.read_bytes())
def encode(value): return (json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode()


def once(text,a,b):
    if text.count(a)!=1: raise ValueError(f'Unexpected hook count {text.count(a)}: {a}')
    return text.replace(a,b,1)


def yard_data(parent,yard,changes):
    world=read(parent/'world.json')
    index=read(parent/'stream-index.json')
    old_world=read(yard/'world.json')['entities']
    old_assets=read(yard/'stream-index.json')['assets']
    objs=world['entities']
    # Use the live R2 walkthrough's measured gap, path and collisions.
    template=copy.deepcopy(objs['r4-right-wall'])
    specs=[('r4-right-wall','r4-right-wall-rear'),('r4-yard-door-front','r4-right-wall-front'),
           ('r4-yard-door-lintel','r4-yard-door-lintel')]
    for name,source in specs:
        result=copy.deepcopy(template)
        for component in ('Transform3D','Mesh3D'):
            result[component]=copy.deepcopy(old_world[source][component])
        objs[name]=result
    trim=copy.deepcopy(objs['r4-skirting-right'])
    for name,z0,z1 in [('r4-skirting-right',-64.76,-62.29),('r4-yard-trim-front',-60.99,-58.56)]:
        obj=copy.deepcopy(trim)
        obj['Transform3D']['z']=(z0+z1)/2
        obj['Mesh3D']['depth']=z1-z0
        objs[name]=obj
    del objs['home-proxy-room-right']
    models=set()
    for name,components in old_world.items():
        if not (name.startswith('annex-') or name.startswith('home-proxy-r4-right-wall-')):continue
        if name in objs: raise ValueError('Yard entity already present '+name)
        objs[name]=components
        if 'Model3D' in components:models.add(components['Model3D']['modelKey'])
    for model in sorted(models):
        if model in index['assets']:continue
        descriptor=old_assets[model]
        path=descriptor['src'].lstrip('/')
        raw=(yard/path).read_bytes()
        assert len(raw)==descriptor['bytes']
        changes[path]=raw
        index['assets'][model]=descriptor
    objs['r4-yard-wayfinding']={
        'Transform3D': {'x':52.76,'y':1.94,'z':-61.64},
        'Visibility': {'visible':False},
        'WorldUI3D': {'node':{'id':'home-yard-wayfinding','type':'Panel','props':{'edge':'gold'},
          'layout':{'padding':4},'children':[{'id':'home-yard-wayfinding-label','type':'Label',
                   'props':{'text':'后院','size':12,'color':'ink'}}]}}}
    changes['world.json']=encode(world)
    changes['stream-index.json']=encode(index)
    return models


def modify_host(host,models):
    pairs=[
      ('const homeNight=new HomeNight(V.homeNight);','const homeNight=new HomeNight(V.homeNight),homeRoom=new HomeRoom();'),
      ('for(const[l,h]of Object.entries(s.placed))',
       'validFurniture(s.homeFurniture)||e("家具布置");for(const[l,h]of Object.entries(s.placed))'),
      ('case"place":if(e.item!==', 'case"home-furniture":return commitFurniture(n,e);case"place":if(e.item!=='),
      ('Object.assign(this.bounds,at.homeBounds)', 'Object.assign(this.bounds,homeBounds)'),
      ('e==="home"?at.homeBounds:e==="bakery"', 'e==="home"?homeBounds:e==="bakery"'),
      ('const e=[];if(Ni(this.player,at.cupTable)<.83){const t=this.life.state();t.placed[d0]===xl?e.push({key:"pickup",label:"收回随身杯"}):Nl(t.bag,xl)===1&&e.push({key:"place",label:"把随身杯放在桌上"})}return',
       'const e=[];return'),
      ('function kh(){var ae;', 'function kh(){return;var ae;'),
      ('Ce=pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation',
       'Ce=homeRoom.active||pe.matches||G||be||e.open||d||u||He||O||L||ne.confirmation'),
      ('const te=me.world;', 'const te=me.world;homeRoom.create(te);'),
      ('children:[...(homeNight.available&&!Y()?','children:[...(ne.place==="home"&&!homeRoom.isYard(ne.place,q)&&!Y()&&!homeRoom.active?[ht("home-decor-open","布置","home-decor-open")]:[]),...(homeNight.available&&!Y()&&!homeRoom.active?'),
      ('ht("bag-button","背包","bag-toggle"),He?ht("map-close-button","关闭地图","map"):ht("room-menu-button","小镇手册","room-menu-toggle")',
       '...homeRoom.active?[]:[ht("bag-button","背包","bag-toggle"),He?ht("map-close-button","关闭地图","map"):ht("room-menu-button","小镇手册","room-menu-toggle")]'),
      ('children:[...ui.length?ui:be?[]:xt.length?xt:',
       'children:[...homeRoom.active?homeRoom.panel(ht):ui.length?ui:be?[]:xt.length?xt:'),
      ('const F=e.open||d||u||I.busy()||Y();',
       'const F=homeRoom.active||e.open||d||u||I.busy()||Y();'),
      ('enqueueAction:(F,ae)=>{var Ee,Ce,Oe;',
       'enqueueAction:(F,ae)=>{var Ee,Ce,Oe;if(F.startsWith("home-decor-")){if(!Y())void homeRoom.action(F.slice(11),{world:te,life:I,place:ne.place,player:q,update:ge,release:We});return}if(homeRoom.active)return;'),
      ('ae=!d&&!u&&!He&&!O&&!L&&!be&&!G&&!pe.matches?ne.actions():[]',
       'ae=!homeRoom.active&&!d&&!u&&!He&&!O&&!L&&!be&&!G&&!pe.matches?ne.actions():[]'),
      ('Xp=F=>{var ae,Ee,Ce,Oe,Qe;',
       'Xp=F=>{var ae,Ee,Ce,Oe,Qe;if(homeRoom.key(F,{world:te,life:I,place:ne.place,player:q,update:ge,release:We}))return;'),
      ('Mt.className="town-world-surface",l.append(Mt);',
       'Mt.className="town-world-surface",l.append(Mt);homeRoom.bindPointer(Mt,()=>oe,()=>({world:te,life:I,player:q,update:ge}));'),
      ('function Zo(F){var Oe;if(d||u||He',
       'function Zo(F){var Oe;if(homeRoom.active||d||u||He'),
      ('const hallBlend=ZA(Ns,vs.entryStart',
       'homeRoom.camera(oe,xt,q,V.camera);\nconst hallBlend=ZA(Ns,vs.entryStart'),
      ('syncHomeSun(te,xt,ui,V.homeWindowSun);',
       'homeRoom.apply(te,I.state(),xt);syncHomeSun(te,xt,ui,V.homeWindowSun);'),
      ('homeNight.sync(te,Yi,dt,V,xt,ui,I.state().townDay,Ke,Ie);',
       'homeNight.sync(te,Yi,dt,V,xt,ui,I.state().townDay,Ke,Ie);if(xt){const wall=te.getComponent("r4-right-wall","Material3D");for(const id of ["r4-yard-door-front","r4-yard-door-lintel"]){te.getComponent(id,"Material3D").emissiveIntensity=wall.emissiveIntensity;}}'),
    ]
    for a,b in pairs:host=once(host,a,b)
    preload='...'+json.dumps(sorted(models),separators=(',',':'))+','
    needle='[b,"baked-rideable-bicycle","town-bus","morning-baker","morning-driver","planter","bench",'
    host=once(host,needle,needle+preload)
    return 'import {HomeRoom,homeBounds,validFurniture,commitFurniture} from "./home-room.mjs";\n'+host


def assemble(parent,yard,strict=True):
    meta=read(parent/'build-info.json')
    if strict and (meta['buildId'],meta['fingerprint'])!=(PARENT_ID,PARENT_SHA):
        raise ValueError('Expected the 21665 parent')
    changes={}
    models=yard_data(parent,yard,changes)
    html=(parent/'play.html').read_text()
    name,=re.findall(r'src="/assets/(town-[^"]+\.js)"',html)
    original=(parent/'assets'/name).read_text()
    host=modify_host(original,models)
    old_phys,=set(re.findall(r'physics-[\w-]+\.js',host))
    tag=sha(host.encode())[:12]
    town,phys=f'town-home-yard-edit-{tag}.js',f'physics-home-yard-edit-{tag}.js'
    changes['assets/'+town]=host.replace(old_phys,phys).encode()
    changes['assets/'+phys]=once((parent/'assets'/old_phys).read_text(),name,town).encode()
    changes['assets/home-room.mjs']=(HERE/'home-room.mjs').read_bytes()
    changes['play.html']=once(html,name,town).encode()
    files={p:sha(b) for p,b in changes.items()}
    sig=sha(encode(dict(parent=meta['fingerprint'],files=files)))
    build='G628-HOME-YARD-EDIT-'+sig[:16]
    changes['build-info.json']=encode({**meta,'buildId':build,'fingerprint':sig,'homeYardParent':meta['buildId']})
    proof=dict(buildId=build,parent=meta['buildId'],parentFingerprint=meta['fingerprint'],
               inputs={p:sha((parent/p).read_bytes()) for p in ['world.json','stream-index.json','play.html',
                  'assets/'+name,'assets/'+old_phys]},outputs={p:sha(b) for p,b in changes.items()})
    return changes,proof


def main():
    a=argparse.ArgumentParser()
    a.add_argument('--parent',type=Path,default=PARENT)
    a.add_argument('--yard',type=Path,default=YARD)
    a.add_argument('--output',type=Path,default=HERE/'dist')
    a.add_argument('--serial',action='store_true',help='allow a later parent if all hooks and room names still match')
    args=a.parse_args()
    changes,proof=assemble(args.parent,args.yard,not args.serial)
    out=args.output
    if out.resolve()==args.parent.resolve():raise ValueError('Use isolated output')
    if not out.exists():shutil.copytree(str(args.parent),str(out))
    elif read(out/'build-info.json').get('homeYardParent')!=proof['parent']:
        raise ValueError('Use isolated output')
    for stale in (out/'assets').glob('*-home-yard-edit-*.js'):
        if stale.relative_to(out).as_posix() not in changes:
            stale.unlink()
    for name,data in changes.items():
        path=out/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
    (HERE/'delta.json').write_bytes(encode(proof))
    print(proof['buildId'])


if __name__=='__main__':main()
