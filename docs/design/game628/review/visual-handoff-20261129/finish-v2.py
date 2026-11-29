"""Try the last V2 framing fixes using the scene team's pinned render assets."""
from hashlib import sha256
import json
from pathlib import Path
import shutil
import argparse

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('source', type=Path, help='verified scene-team static root')
parser.add_argument('output', type=Path, help='new static root for PM scene changes')
args = parser.parse_args()
source = args.source.resolve()
ROOT = args.output.resolve()
BRANCH = {'key': 'v2-canopy-vine', 'kind': 'model', 'src': '/art/home-window-light/window-branch.glb'}
LEAF_LIGHT = {'key': 'v2-warm-leaf-print', 'kind': 'texture', 'src': '/art/home-v5/left-bounce.png'}
expected = {
    'scenes/my-home-v2-main.json': '0cc65046d65ece2ab48c2a70a19e5b74d1e3167ef621b0f548d077149d0ba697',
    'scenes/my-home-v2-expanded.json': '61f3a181b4d45e0ac218151a7364f316517b3fdd8a785eb56fe35f2bca926e0f',
    'art/home-window-light/window-branch.glb': '6c5d567c509e66328bd7f00bd88b13e0d0b9898948ff4b38122d44335ce4995a',
    'art/home-v5/left-bounce.png': 'd750449b89222fcb71c32e84fbc315fe1ee123c334cbd2c23bd46395b0af48ca',
}
if ROOT.exists() or ROOT.is_relative_to(source) or source.is_relative_to(ROOT):
    parser.error('output must be a new directory outside the source')
for name, digest in expected.items():
    file = source / name
    if not file.is_file() or sha256(file.read_bytes()).hexdigest() != digest:
        parser.error(f'source fingerprint does not match: {name}')
shutil.copytree(source, ROOT)

for name in ('my-home-v2-main', 'my-home-v2-expanded'):
    scene = ROOT / 'scenes' / (name + '.json')
    info = json.loads(scene.read_text())
    entities = info['manifest']['entities']
    existing = {asset['key'] for asset in info['assets']}
    info['assets'].extend(asset for asset in (BRANCH, LEAF_LIGHT) if asset['key'] not in existing)
    entities['main-door-open-leaf']['Transform3D']['rotY'] = 1.27
    # Canopy stays above the cutaway roof line and casts using the scene's sunlight.
    for i, (x, y, z, yaw, pitch, roll, scale) in enumerate([
        (-8.18, 3.99, -4.67, -.30, -.07, .31, 2.05),
        (-6.68, 4.84, -4.77,  .64, .07, -.13, 1.74),
        (-5.48, 5.35, -4.82, -.28, .13, .16, 1.42),
        (8.50, 4.31, -4.55, 2.15, -.05, -.34, 1.99),
        (6.95, 4.93, -4.78, 2.70, -.04, .22, 1.64),
        (5.66, 5.55, -4.81, 2.40, .08, -.20, 1.16),
    ]):
        entities['upper-framing-branch-' + str(i)] = {
            'Transform3D': {'x':x,'y':y,'z':z,'rotY':yaw,'rotX':pitch,'rotZ':roll},
            'Model3D': {'modelKey':BRANCH['key'],'scale':scale},
        }
    # Reuse the approved transparent warm leaf mask on ground surfaces only.
    for i, (x, z, y, width, depth, strength) in enumerate([
        (-7.10, 4.32, .010, 2.40, 1.03, .85),
        (-3.40, 4.06, .010, 2.85, 1.45, .66),
        ( 1.76, 4.21, .010, 2.28, 1.42, .65),
        ( 6.28, 5.14, -.095, 3.28, 1.82, .69),
        ( 8.00, 3.90, .010, 2.42, 1.06, .9),
    ]):
        entities['sidewalk-leaf-light-' + str(i)] = {
            'Transform3D': {'x': x, 'y': 0, 'z': z},
            'Decal3D': {'tex':LEAF_LIGHT['key'],'width':width,'height':depth,
                        'rotation': -.78, 'y':y, 'opacity':strength},
        }
    scene.write_text(json.dumps(info, ensure_ascii=False, indent=2) + '\n')
