"""Build and check one fixed 17 December review from authorized inputs."""
from pathlib import Path
import argparse,hashlib,json,subprocess,sys,tempfile
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('source',type=Path,help='Internal input root containing handoffs/')
parser.add_argument('output',type=Path,help='New directory outside the input trees')
parser.add_argument('--walk',type=Path,help='Directory of pinned walk sources')
args=parser.parse_args()
src=args.source.resolve()/'handoffs'
out=args.output.resolve()
parent=src/'game628-home-navigation-20261217/atelier/dist'
overlay=src/'game628-f-scene-20261217/G628-F-TOWN-d437998b1e0ba813-overlay.zip'
tracked=here.parents[4]/'handoffs/game628-f-walk-check-20261217'
walk=args.walk.resolve() if args.walk else (tracked if (tracked/'apply.py').is_file() else src/tracked.name)
pin=json.loads((here/'inputs.json').read_text())
if out.exists() or any(root in out.parents for root in [parent,walk,overlay.parent]):
    raise SystemExit('Use a new output outside the input trees')
if not (parent/'build-info.json').is_file() or json.loads((parent/'build-info.json').read_text())['buildId']!=pin['parent']:
    raise SystemExit(f'Missing or wrong parent {parent}')
if any(p.is_symlink() for p in parent.rglob('*')):
    raise SystemExit('Unexpected symlink inside parent')
for p,sha in [(overlay,pin['overlay'])]+[(walk/k,v) for k,v in pin['walk'].items()]:
    allowed=[sha]
    if p==walk/'apply.py': allowed.append(pin['portableApply'])
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() not in allowed:
        raise SystemExit(f'Missing or wrong input {p}')
out.parent.mkdir(parents=True,exist_ok=True)
def run(script,*params):
    subprocess.run([sys.executable,'-I','-B',script,*params],check=True)
with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
    stage=Path(tmp)/'town'
    result=Path(tmp)/'candidate'
    run(here.parent/'f-scene-20261217/replay.py','apply',parent,stage,overlay)
    run(here/'rebuild.py',stage,result,'--walk',walk/'apply.py')
    if out.exists(): raise SystemExit('Output appeared during build')
    result.rename(out)
print('Verified',out)
