"""Reproduce the art study from the scene team's external F-TOWN export."""
import argparse,json,subprocess,sys,tempfile
from pathlib import Path
here=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('scene',type=Path)
parser.add_argument('output',type=Path)
parser.add_argument('--walk',type=Path,help='Optional animation team apply.py')
args=parser.parse_args()
source=args.scene.resolve()
dest=args.output.resolve()
def meta(path):
    return json.loads((path/'build-info.json').read_text())
if meta(source)['buildId']!='G628-F-TOWN-d437998b1e0ba813':
    raise SystemExit('Wrong scene parent')
if dest.exists() or source in dest.parents: raise SystemExit('Use a new destination outside scene')
def run(*argv):
    subprocess.run(argv,cwd=here,check=True)
with tempfile.TemporaryDirectory() as scratch:
    for name in ('object','strokes','pigment','rich'):
        out=dest if name=='rich' and not args.walk else Path(scratch)/name
        run(sys.executable,'-X','utf8',name+'.py',source,out)
        source=out
    run('node','policy-test.mjs',source)
    if meta(source)['buildId']!='G628-F-RICH-8fcdcb165cac5187': raise SystemExit('Art mismatch')
    if args.walk:
        run(sys.executable,'-X','utf8',args.walk.resolve(),source,dest,'--expect',meta(source)['fingerprint'])
        run(sys.executable,'baseline.py','check',dest)
