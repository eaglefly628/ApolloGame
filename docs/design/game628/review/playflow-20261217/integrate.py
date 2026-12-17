import shutil
import package_tools as package
"""Assemble independent repairs against the actual 21665 runtime in an immutable preview."""
from pathlib import Path
import json
import hashlib
from zipfile import ZipFile
import runpy
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
H = package.H
BASE = H / 'game628-bakery-art-match-20261213/dist/G628-BAKERY-BREAKFAST-6d078c861e9a55b2'
def owner(name):
    return H / ('game628-' + name + '-20261213')
def module(name):
    return runpy.run_path(str(owner(name) / 'apply.py'))
def write(site, path, data):
    dest=site/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(data) if isinstance(data,bytes) else dest.write_text(data)

art=module('arrival-ui-21665')
task=module('task-dialogue-focus')
home=module('home-yard-furnishing')
room=module('bakery-room-camera')
motion=module('front-jitter-21665')
verify=vars(package)
out=HERE/'dist'
out.mkdir(exist_ok=True)
with TemporaryDirectory(dir=out) as temp:
    site=Path(temp)/'site'
    residents=owner('npc-cat-presence-21665')
    receipt=json.loads((residents/'increment.json').read_text())
    assert receipt['parent']==BASE.name
    recovered=residents/'dist'/'G628-NPC-CATS-7d6cfd13158bb487'
    meta=verify['verify'](recovered)
    shutil.copytree(recovered,site)
    perf=module('loading-performance-21665')
    play=(site/'play.html').read_text()
    match,=task['MODULE'].finditer(play)
    host=site/match['host']
    retired=perf['RETIRED']
    chunks=json.loads((site/'stream-index.json').read_text())['chunks']
    assert not set(retired).intersection(k for chunk in chunks for k in chunk['models'])
    first=perf['FILTER']
    host.write_text(perf['once'](host.read_text(),first,first+'.filter(F=>!'+json.dumps(retired,separators=(',',':'))+'.includes(F))'))
    runpy.run_path(str(HERE/'resume-title.py'))['apply'](site)
    review = owner('review63-art-ui')
    spec=json.loads((review/'evidence/package.json').read_text())
    assert spec['base']==verify['fingerprint'](BASE)
    with ZipFile(review/'delta.zip') as bundle:
        for path,checksum in spec['files'].items():
            if path.startswith('appearance-preview/') or path in ('assets/task-dialogue-ui.mjs','task-dialogue.css'):
                data=bundle.read(path)
                assert hashlib.sha256(data).hexdigest()==checksum,path
                write(site,path,data)
    write(site,'assets/task-dialogue-ui.mjs',(review/'task-dialogue-ui.mjs').read_bytes())
    write(site,'appearance-preview/avatar-ui-assets/first-look.css',(review/'first-look.css').read_bytes())
    runpy.run_path(str(HERE/'first-look-load.py'))['apply'](site)
    changes,_=home['assemble'](site,home['YARD'],False)
    for path,data in changes.items():
        if path!='build-info.json': write(site,path,data)
    for path,data in motion['transform'](site).items(): write(site,path,data)
    html=(site/'play.html').read_text()
    match,=task['MODULE'].finditer(html)
    host=site/match['host']
    camera=json.loads((owner('bakery-room-camera')/'camera.json').read_text())
    code=room['transform'](host.read_text(),camera)
    paper=runpy.run_path(str(review/'paper.py'))
    host.write_text(paper['patch'](task['transform_host'](code)))
    style=site/'task-dialogue.css'
    paper_css=(review/'paper.css').read_text()[:1254]
    if hashlib.sha256(paper_css.encode()).hexdigest()!='6b4847223549df4b12688c2f7e82b722d329851924e71fb39ca9d9b4f80c39b9':
        raise ValueError('Expected the 21694 paper stylesheet prefix')
    style.write_text(style.read_text()+'\n'+paper_css)
    (site/'play.html').write_text(html.replace('</head>',task['STYLE']+'\n</head>').replace('</body>',task['DIALOG']+'</body>'))
    for name in ('answer','focus','pressed','return'):
        write(site,'town-paper/'+name+'.svg',(owner('dialogue-art')/'skins'/(name+'.svg')).read_bytes())
    write(site,'handbook-fit/handbook-paper.css',(HERE/'handbook-paper.css').read_bytes())
    page = site/'play.html'
    page.write_text(page.read_text().replace('</head>','<link rel="stylesheet" href="/handbook-fit/handbook-paper.css"></head>'))
    subprocess.run(['node','--input-type=module','--check'],input=host.read_text(),text=True,check=True)
    fp=verify['fingerprint'](site)
    name='G628-PLAYFLOW-REVIEW-'+fp[:16]
    meta.update(buildId=name,fingerprint=fp,reviewBaseline=BASE.name)
    (site/'build-info.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
    if not (out/name).exists():site.rename(out/name)
    verify['verify'](out/name)
    print(out/name)
