"""Apply home movement only to the checked 21671 title and world build."""
import hashlib
import json
import re
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
PARENT = HERE.parent / 'game628-home-yard-furnishing-20261213/dist'
DIST = HERE / 'dist'
FINGERPRINT = '0ef2975eae42e25c3136bc945cf263274fb24c3018244a8d8c855696e8c6c265'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode()


def replace(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f'Expected one matching home hook: {before}')
    return text.replace(before, after, 1)


def main():
    original = json.loads((PARENT/'build-info.json').read_bytes())
    assert original['fingerprint'] == FINGERPRINT
    html = (PARENT/'play.html').read_text()
    entry, = re.findall(r'src="/assets/(town-[^"]+\.js)"', html)
    host = (PARENT/'assets'/entry).read_text()
    physics, = set(re.findall(r'physics-[\w-]+\.js', host))
    hooks = [
        ('homeRoom=new HomeRoom();', 'homeRoom=new HomeRoom(),homeNav=new HomeNavigation();'),
        ('Ni(this.player,at.bed)<.78', 'Ni(this.player,at.bed)<.52'),
        ('e==="enter-home"?at.returnInside:', 'e==="enter-home"?{x:at.returnInside.x,y:-60.53}:'),
        ('return z==null||z.update(!transport?.mounted&&!!(Ce.dx||Ce.dy)),',
         'return homeNav.move=Ce,z==null||z.update(!transport?.mounted&&!!(Ce.dx||Ce.dy)),'),
        ('homeRoom.camera(oe,xt,q,V.camera);', 'homeNav.camera(oe,xt,q,homeRoom.active,V.camera);'),
        ('const Kv=me.subscribe(()=>{var fi;ne.postTick(),',
         'const Kv=me.subscribe(()=>{var fi;homeNav.step(ne.place,q,homeRoom.active||Y()||I.busy()||!!transport?.mounted||!!d||!!u,1/me.tickRate,action=>Zo(action,true));ne.postTick(),'),
        ('children:[...homeRoom.active?homeRoom.panel(ht):ui.length?ui:be?[]:xt.length?xt:',
         'children:[...homeRoom.active?homeRoom.panel(ht):ui.length?ui:be?[]:homeNav.hint(ne.place,q)&&!Y()?[Ct("home-door-direction",homeNav.hint(ne.place,q),14,true),...xt]:xt.length?xt:'),
        ('function Zo(F){var Oe;', 'function Zo(F,awaitTravel=false){var Oe;'),
        ('return ne.act(ae).then(()=>{var Qe;', 'const travel=ne.act(ae).then(()=>{var Qe;'),
        ('ge(),ae==="open-shelf"&&tt())}),!0}function Lh',
         'ge(),ae==="open-shelf"&&tt());return Ee!==ne.place});return awaitTravel?travel:!0}function Lh'),
        ('trace:(F=Wf(te))==null?void 0:F.events.slice(),morning:',
         'trace:(F=Wf(te))==null?void 0:F.events.slice(),homeNavigation:homeNav.events.slice(),morning:'),
    ]
    for before,after in hooks:
        host = replace(host,before,after)
    visible = [f'r4-entry-{name}' for name in ('front','front-border','front-weave','yard','yard-border','yard-weave','sill','post','yard-sill','yard-jamb','yard-post','yard-header','yard-cap','yard-end','yard-rail','yard-crown','window-mid','window-cross','window-head','window-edge')]
    visible.extend(['r4-p0-front-leaf','r4-entry-left','r4-entry-right',
                    'r4-entry-front-a','r4-entry-front-b','r4-entry-yard-a','r4-entry-yard-b'])
    host = replace(host, '...["k-home-daisy-pot","r2-yard-bench"', '...["p0-home-green-door","k-home-daisy-pot","r2-yard-bench"')
    host = replace(host, 'homeNav.camera(oe,xt,q,homeRoom.active,V.camera);',
                   'homeNav.camera(oe,xt,q,homeRoom.active,V.camera);for(const id of '+json.dumps(visible)+'){const visibility=te.getComponent(id,"Visibility");if(visibility)visibility.visible=xt&&!homeRoom.active;}')
    host = 'import {HomeNavigation} from "./home-navigation.mjs";\n' + host
    module = (HERE/'home-navigation.mjs').read_bytes()
    world = json.loads((PARENT/'world.json').read_bytes())
    objects = world['entities']
    # Mirror both the open leaf and its footprint across the hinge plane.
    leaf = objects['r4-p0-front-leaf']['Transform3D']
    leaf['rotY'] = -leaf['rotY']
    footprint = objects['home-proxy-door-leaf-open']['Transform']
    footprint['y'] = 2 * leaf['z'] - footprint['y']
    def trim(name, x, y, z, width, height, depth, color):
        objects['r4-entry-' + name] = {
            'Transform3D': dict(x=x, y=y, z=z),
            'Mesh3D': dict(shape='box', width=width, height=height, depth=depth, frontTint=color),
            'Material3D': dict(color=color, roughness=.8),
            'Visibility': dict(visible=False),
        }
    for name, x, z, w, depth in [('front',49,-59.93,.95,.75),('yard',52.34,-61.64,.85,1.18)]:
        trim(name, x,.009,z,w,.018,depth,0x507455)
        trim(name+'-border',x,.02,z,w-.075,.006,depth-.075,0xffda91)
        trim(name+'-weave',x,.025,z,w-.12,.006,depth-.12,0x608762)
    for suffix, sign in [('a',-1), ('b',1)]:
        trim('front-'+suffix,49+sign*.085,.033,-59.93,.23,.009,.065,0xffedb3)
        objects['r4-entry-front-'+suffix]['Transform3D']['rotY'] = sign*.65
        trim('yard-'+suffix,52.34,.033,-61.64+sign*.085,.065,.009,.23,0xffedb3)
        objects['r4-entry-yard-'+suffix]['Transform3D']['rotY'] = -sign*.65
    trim('left',47.48,.105,-59.26,1.96,.21,.15,0xf5ceaa)
    trim('right',51.24,.105,-59.26,3.34,.21,.15,0xf5ceaa)
    trim('sill',49,.035,-59.34,1.12,.07,.18,0x91522d)
    trim('post',49.55,.33,-59.34,.12,.66,.16,0x507455)
    trim('yard-sill',52.91,.035,-61.64,.22,.07,1.34,0x91522d)
    trim('yard-jamb',52.91,1.13,-62.29,.20,2.26,.12,0x507455)
    trim('yard-post',52.91,1.13,-60.99,.20,2.26,.12,0x507455)
    trim('yard-header',52.91,2.25,-61.64,.21,.14,1.48,0x507455)
    trim('yard-cap',52.91,2.34,-61.64,.24,.055,1.56,0xc58c51)
    # The garden-facing wall has a large open window above a plaster base.
    base = objects['r4-yard-door-front']
    base['Mesh3D'].update(height=.78, depth=1.73)
    base['Transform3D'].update(y=.39, z=-60.125)
    trim('yard-rail',52.92,.81,-60.125,.19,.065,1.73,0xb57b46)
    trim('yard-end',52.92,1.5,-59.32,.14,3,.13,0x507455)
    trim('yard-crown',52.92,2.65,-60.125,.13,.7,1.73,0xf5ceaa)
    trim('window-mid',52.92,1.56,-60.125,.085,1.48,.055,0x507455)
    trim('window-cross',52.92,1.78,-60.125,.085,.055,1.67,0x507455)
    trim('window-head',52.92,2.26,-60.125,.16,.09,1.72,0x507455)
    trim('window-edge',52.92,.864,-60.125,.135,.065,1.72,0x507455)
    scene = encode(world)
    host = replace(host, 'Rl("/world.json")', f'Rl("/world.json?v={digest(scene)[:16]}")')
    host = replace(host, './home-navigation.mjs', f'./home-navigation.mjs?v={digest(module)[:16]}')
    tag = digest(host.encode()+module)[:12]
    town, phys = f'town-home-navigation-{tag}.js', f'physics-home-navigation-{tag}.js'
    changes = {
        'assets/home-navigation.mjs':module,
        'assets/'+town:host.replace(physics,phys).encode(),
        'assets/'+phys:replace((PARENT/'assets'/physics).read_text(),entry,town).encode(),
        'play.html':replace(html,entry,town).encode(),
    }
    changes['world.json'] = scene
    hashes = {name:digest(data) for name,data in changes.items()}
    fingerprint=digest(encode(dict(parent=FINGERPRINT,files=hashes)))
    build='G628-HOME-NAVIGATION-'+fingerprint[:16]
    changes['build-info.json']=encode({**original,'buildId':build,'fingerprint':fingerprint,'homeNavParent':original['buildId']})
    if not DIST.exists():
        shutil.copytree(str(PARENT),str(DIST))
    elif json.loads((DIST/'build-info.json').read_bytes()).get('homeNavParent')!=original['buildId']:
        raise ValueError('Use isolated preview directory')
    for previous in (DIST/'assets').glob('*-home-navigation-*.js'):
        if previous.relative_to(DIST).as_posix() not in changes:
            previous.unlink()
    for name,payload in changes.items():
        path=DIST/name
        path.write_bytes(payload)
    (HERE/'delta.json').write_bytes(encode(dict(buildId=build,parent=original['buildId'],
        parentFingerprint=FINGERPRINT,changes={name:digest(data) for name,data in changes.items()})))
    print(build)


if __name__=='__main__':
    main()
