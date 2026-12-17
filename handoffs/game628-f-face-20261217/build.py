"""Replay the Game628 F character pass over a frozen static site."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic

import envelope
import portrait_assets as portrait
import portrait_mesh
import stationery

HERE=Path(__file__).resolve().parent
BASE=HERE.parent/'game628-wax-f-20261217'/'preview'
UI='appearance-preview'
ART=UI+'/wax-face'
POSE=portrait.ROOT

def read_json(path):return json.loads(path.read_bytes())
def sha(data):return hashlib.sha256(data).hexdigest()

def paint_source(code,studio):
    old='v instanceof Qi&&v.color.set(b)' if studio else 'w instanceof on&&w.color.set(E)'
    args='d,i,i.iris,this.browPreview,y,s' if studio else 'h,i,i.iris,this.browPreview,b,s'
    node='d' if studio else 'h'
    if code.count(old)!=1 or 'function paintWaxMesh(' in code:
        raise ValueError('Appearance painting revision changed')
    call=';applyFPortrait('+args+');paintWaxMesh('+node+', fWaxMaterials)'
    material=portrait.encode(read_json(HERE/'materials.json')).decode().strip()
    code=code.replace(old,old+call)
    if studio:
        immediate='y.setBackgroundTexture(oT);'
        init='M instanceof HTMLElement&&y.init(M)'
        if code.count(immediate)!=1 or code.count(init)!=1:
            raise ValueError('Studio backdrop init seam changed')
        code=code.replace(immediate,'').replace(init,init+';y.setBackgroundTexture("/appearance-preview/wax-face/stage.png")')
    return (code+'\nconst fWaxMaterials = '+material+';\n'+
            (HERE/'portrait-paint.js').read_text().replace('function portrait(','function applyFPortrait(')+
            '\n'+(HERE/'wax-paint.js').read_text())

def editor_data(scene,profile):
    def style(n):
        match=re.fullmatch(r'headShape-(\d+)-(?:selected|available)',n['id'])
        if match and n['type']=='Button':
            n['props']['icon']=f'/{ART}/head-{match[1]}.png'
        for c in n.get('children',[]): style(c)
    style(scene['layout'])
    entities=scene['manifest']['entities']
    for key in ('ambient','sun'):
        entities[key]['Light3D'].update(profile['studio'][key])
    floor=entities['floor'];floor['Mesh3D']['frontTint']=profile['studio']['floor']
    floor['Material3D']['color']=profile['studio']['floor']
    entities['sun']['Light3D']['castShadow']=True
    return scene

def transform(site):
    """Return path -> bytes. The output includes neither title nor world config."""
    site=Path(site)
    locks=read_json(HERE/'inputs.json')
    updates={}
    for path,h in locks['modelInputs'].items():
        if sha((site/path).read_bytes())!=h:raise ValueError('Character input changed: '+path)
    baked=portrait.geometry(site)
    updates[portrait.BANK]=baked[-1]
    for path in locks['modelInputs']:
        if not path.endswith('.gltf'):continue
        model=portrait.dress((site/path).read_bytes(),baked)
        updates[path]=portrait.encode(envelope.round_garments(model,site))
    for studio,entry,pattern in [
        (True,UI+'/index.html',r'/(appearance-preview/avatar-ui-assets/editor-[\w-]+\.js)'),
        (False,'play.html',r'/(assets/town-[\w-]+\.js)'),
    ]:
        bundle,=re.findall(pattern,(site/entry).read_text())
        old=(site/bundle).read_text()
        # Allow other changes in the same bundle. Guard the body of the appearance callback.
        start=old.index('this.modelLooks.set(')
        stop=old.index('})})}',old.index('.color.set(',old.index('heroineUpperHair',start)))
        if sha(old[start:stop].encode())!=locks['callback'][str(studio)]:
            raise ValueError('Appearance callback diverged in '+bundle)
        code=paint_source(old,studio).encode()
        subprocess.run(['node','--input-type=module','--check'],input=code,check=True)
        updates[bundle]=code
    scene=UI+'/scenes/avatar-studio.json'
    updates[scene]=portrait.encode(editor_data(read_json(site/scene),read_json(HERE/'materials.json')))
    css,=re.findall(r'/(appearance-preview/avatar-ui-assets/editor-[\w-]+\.css)',(site/UI/'index.html').read_text())
    updates[css]=(site/css).read_bytes()+b'\n'+(HERE/'workbench.css').read_bytes()
    updates[ART+'/stage.png']=stationery.stage()
    before=portrait_mesh.head((site/POSE/'head-cheek-jaw-v2.bin').read_bytes())[2]
    for path,data in [*stationery.stock(),*stationery.icons(before)]: updates[f'{ART}/{path}']=data
    return updates

def inventory(site):
    return {p.relative_to(site).as_posix():sha(p.read_bytes()) for p in site.rglob('*') if p.is_file() and p.name!='build-info.json'}

def build(site):
    then=monotonic()
    baseline=inventory(site)
    changes=transform(site)
    hashes={path:sha(raw) for path,raw in changes.items()}
    merged={**baseline,**hashes}
    fingerprint=sha(portrait.encode(dict(sorted(merged.items()))))
    name='G628-F-AVATAR-'+fingerprint[:16]
    dest=HERE/'dist'/name
    dest.parent.mkdir(exist_ok=True)
    info=read_json(site/'build-info.json')
    parent=info['buildId']
    if not dest.exists():
        with TemporaryDirectory(dir=dest.parent) as tmp:
            staging=Path(tmp)/'stage'
            if sys.platform == 'darwin':
                subprocess.run(['cp', '-cR', site, staging], check=True)
            else:
                shutil.copytree(site, staging)
            for path,raw in changes.items():
                file=staging/path;file.parent.mkdir(parents=True,exist_ok=True);file.write_bytes(raw)
            info.update(buildId=name,fingerprint=fingerprint,avatarParent=parent)
            (staging/'build-info.json').write_bytes(portrait.encode(info))
            staging.rename(dest)
    assert inventory(dest)==merged
    model_changes=sum(Path(k).suffix=='.gltf' for k in changes)
    receipt={'build':name,'fingerprint':fingerprint,'parent':parent,'changes':hashes,
             'glTFs':model_changes,'byteIdenticalFiles':len(merged)-len(changes),
             'seconds':round(monotonic()-then,2)}
    (HERE/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(dest,flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--source',default=BASE,type=Path)
    p.add_argument('--overlay',type=Path)
    args=p.parse_args()
    if args.overlay:
        files=transform(args.source)
        args.overlay.mkdir(parents=True, exist_ok=False)
        for rel,data in files.items():
            target=args.overlay/rel;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
    else:build(args.source)
