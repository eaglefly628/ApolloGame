"""Rebuild only the home layers in a fresh checkout, using a read-only internal depot."""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
yard = root.parent / 'game628-home-yard-furnishing-20261213'
finish = root.parent / 'game628-f-home-20261217'
stages = [root / name for name in ('afternoon', 'suite', 'atelier')]


def run(path, *args):
    subprocess.run([sys.executable, '-X', 'utf8', path, *args], check=True)


def main(depot, joint):
    extras = []
    for folder in [yard, root, *stages, finish]:
        if (folder / 'dist').exists():
            raise SystemExit(f'Use a clean checkout, found {folder}/dist')
    for name, spec in json.loads((root / 'inputs.json').read_bytes()).items():
        if spec['role'] == 'edit-only' or (spec['role'] == 'joint-only' and not joint):
            continue
        path = depot / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != spec['sha256']:
            raise SystemExit(f'Missing or modified: {name}')
        if spec['role'] == 'joint-only':
            extras.append((path, root.parents[1] / name))
        if spec['role'] == 'decor':
            target = root / 'atelier' / 'atelier.glb'
            if not target.exists():
                shutil.copyfile(path, target)
            elif target.read_bytes() != path.read_bytes():
                raise SystemExit(f'Unexpected local file: {target}')
    base = depot / 'handoffs'
    run(yard / 'apply.py', '--parent', base / 'game628-bakery-art-match-20261213/dist/G628-BAKERY-BREAKFAST-6d078c861e9a55b2',
        '--yard', base / 'game628-home-yard-live-20261207/dist')
    run(root / 'apply.py')
    previous = root
    for stage in stages:
        shutil.copytree(previous / 'dist', stage / 'dist')
        run(stage / 'build.py')
        previous = stage
    run(finish / 'build.py')
    for path, target in extras:
        target.parent.mkdir(exist_ok=True, parents=True)
        with target.open('xb') as dest:
            dest.write(path.read_bytes())


if __name__ == '__main__':
    if len(sys.argv) < 2 or sys.argv[2:] not in ([], ['--joint']) or not __debug__:
        raise SystemExit('python3 replay.py <internal-depot-root> [--joint]')
    main(Path(sys.argv[1]).resolve(), '--joint' in sys.argv[2:])
