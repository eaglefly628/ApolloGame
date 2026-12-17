"""Copy the frozen 21482 build and replace its sky-band texture."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('base', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()

parent = 'G628-CANOPY-HAIR-7a8c2085601289f5'
relative = Path('art/weather-clouds/cloud-belt.png')
meta = json.loads((args.base / 'build-info.json').read_text(encoding='utf-8'))
if meta['buildId'] != parent:
    parser.error(f'Expected {parent}')
base_sha = hashlib.sha256((args.base / relative).read_bytes()).hexdigest()
if base_sha != 'a77e451e815d9cad67d3d9978a3f74e37429557e90b45eab25294785e8116ea7':
    parser.error('Frozen cloud texture SHA-256 mismatch')
if args.output.exists() or args.base.resolve() in args.output.resolve().parents:
    parser.error('Output must be a new directory outside the baseline')

texture = Path(__file__).resolve().parent / 'increment' / relative
sha = hashlib.sha256(texture.read_bytes()).hexdigest()
fingerprint = hashlib.sha256(f'{parent}:{sha}'.encode('ascii')).hexdigest()
shutil.copytree(args.base, args.output)
shutil.copyfile(texture, args.output / relative)
meta.update(buildId='G628-FRONT-CLOUD-'+fingerprint[:16], fingerprint=fingerprint,
            frontCloudParent=parent, frontCloudDelta={relative.as_posix(): sha})
(args.output / 'build-info.json').write_text(json.dumps(meta, indent=2)+'\n',encoding='utf-8')
print(meta['buildId'])
