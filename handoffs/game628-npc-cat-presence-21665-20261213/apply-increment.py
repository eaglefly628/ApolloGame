"""Apply a sealed packet to a fresh directory; never changes the parent tree."""
from pathlib import Path
import argparse,hashlib,json,shutil
p=argparse.ArgumentParser();p.add_argument('parent',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
HERE=Path(__file__).resolve().parent
m=json.loads((HERE/'MANIFEST.json').read_text());sha=lambda b:hashlib.sha256(b).hexdigest()
assert not a.output.resolve().is_relative_to(a.parent.resolve()) and not a.output.exists(),'fresh sibling output required'
rows={f.relative_to(a.parent).as_posix():sha(f.read_bytes()) for f in sorted(a.parent.rglob('*')) if f.is_file() and f.name!='build-info.json'}
assert sha(json.dumps(rows,sort_keys=True).encode())==m['parentFingerprint'],'wrong or modified parent'
for rel,f in m['files'].items():
 assert not Path(rel).is_absolute() and '..' not in Path(rel).parts
 data=(HERE/rel).read_bytes();assert sha(data)==f['sha256'] and len(data)==f['bytes'],rel
 if f.get('before') is not None:assert rows.get(rel)==f['before'],rel
shutil.copytree(a.parent,a.output)
for rel in m['files']:
 target=a.output/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(HERE/rel,target)
result={f.relative_to(a.output).as_posix():sha(f.read_bytes()) for f in sorted(a.output.rglob('*')) if f.is_file() and f.name!='build-info.json'}
assert sha(json.dumps(result,sort_keys=True).encode())==m['fingerprint']
print(m['buildId'],a.output)
