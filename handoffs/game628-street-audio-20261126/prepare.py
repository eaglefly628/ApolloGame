"""Verify the separately supplied Game628 baseline and materialize audio entry sources."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
from shutil import copy2
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
BASE = 'handoffs/game628-unified-motion-20261126'
ENTRY = ('main.ts', 'host.ts', 'index.html', 'prototype/index.html')


def check(root, group):
    problems = []
    for item in group['files']:
        relative = item['path']
        path = root / relative
        if not path.is_file() or path.stat().st_size != item['bytes']:
            problems.append(relative)
        else:
            with path.open('rb') as stream:
                if file_digest(stream, 'sha256').hexdigest() != item['sha256']:
                    problems.append(relative)
    return problems


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify without generating files')
    parser.add_argument('--source-root', type=Path, default=REPO)
    parser.add_argument('--assets', nargs='*', choices=('street', 'ride', 'avatar'), default=[])
    args = parser.parse_args()
    baseline = json.loads((HERE / 'baseline-assets.json').read_text())['groups']
    selected = ('sources', *args.assets)
    problems = [path for group in selected for path in check(args.source_root, baseline[group])]
    if problems:
        for path in problems[:12]:
            print(path)
        raise SystemExit(f'{len(problems)} baseline files missing or different. See baseline-assets.json.')
    if not args.check:
        with TemporaryDirectory() as temp:
            work = Path(temp)
            for name in ENTRY:
                dest = work / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                copy2(args.source_root / BASE / name, dest)
            subprocess.run(['git', 'apply', '--unidiff-zero', '-'], cwd=work, check=True,
                           input=(HERE / 'street-entry.patch').read_bytes().replace(b'\r\n', b'\n'))
            for name in ENTRY:
                dest = HERE / name
                if dest.exists() and dest.read_bytes() != (work / name).read_bytes():
                    raise SystemExit(f'Existing audio entry differs: {name}')
            for name in ENTRY:
                dest = HERE / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.exists():
                    copy2(work / name, dest)
    print('Game628 baseline verified: ' + ', '.join(selected))


if __name__ == '__main__':
    main()
