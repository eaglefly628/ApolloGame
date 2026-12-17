"""Apply the sunny cloud eligibility guard to a new R3 preview copy."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('base', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()

parent = 'G628-FRONT-CLOUD-2cc408a67f7ded48'
expected = {'assets/town-canopy-489d0255f80a.js': '13c02a9258b6ae5bfa9592fbabf3cf1e2cde415d713a040622db799489d3f595', 'art/weather-clouds/sky-clouds.mjs': '9bb6dd4ab1e9406047d2415ada94c532ad6956db940e2e3d17e0f2a3cb97004d'}
host, module = expected
meta = json.loads((args.base / 'build-info.json').read_text(encoding='utf-8'))
if meta['buildId'] != parent:
    parser.error(f'Expected {parent}')
for path, digest in expected.items():
    if hashlib.sha256((args.base / path).read_bytes()).hexdigest() != digest:
        parser.error(f'Frozen source mismatch for {path}')
if args.output.exists() or args.base.resolve() in args.output.resolve().parents:
    parser.error('Output must be a new directory outside the baseline')

source = (args.base / host).read_bytes()
anchor = b'&&cloudArtReady();'
if source.count(anchor) != 1:
    parser.error('Expected exactly one cloud eligibility hook')
new_module = Path(__file__).resolve().parent / 'increment/sky-clouds.mjs'
delta = {
    host: source.replace(anchor, b'&&cloudArtReady(O);'),
    module: new_module.read_bytes(),
}
shutil.copytree(args.base, args.output)
for path, content in delta.items():
    (args.output / path).write_bytes(content)
hashes = {path: hashlib.sha256(content).hexdigest() for path, content in delta.items()}
fingerprint = hashlib.sha256(json.dumps(hashes, sort_keys=True).encode('ascii')).hexdigest()
meta.update(buildId='G628-R3-SKY-GUARD-'+fingerprint[:16], fingerprint=fingerprint,
            skyGuardParent=parent, skyGuardDelta=hashes)
(args.output / 'build-info.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf-8')
print(meta['buildId'])
