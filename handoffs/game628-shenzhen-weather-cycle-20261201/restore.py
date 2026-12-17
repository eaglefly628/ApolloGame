"""Restore the frozen street inputs and apply this seat's weather overlay."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
WORK = HERE.parent / 'game628-weather-work'
OVERLAY = (
    'weather-cycle.ts',
    'snow-footprints.ts',
    'site/art/weather-cycle/index.json',
    'site/art/weather-cycle/moon.png',
    'site/art/weather-cycle/stars.png',
)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inputs', required=True, type=Path, help='Verified USB input root')
    args = parser.parse_args()
    if WORK.exists():
        parser.error(f'Restore target already exists: {WORK.name}')
    manifest = json.loads((HERE / 'PC-INPUTS.json').read_text(encoding='utf-8'))
    bad = []
    inputs = {}

    for entry in manifest['files']:
        source = args.inputs / entry['path']
        if source.is_file():
            data = source.read_bytes()
        elif repo_path := entry.get('repositoryPath'):
            ref = f"{manifest['repositoryBaseline']}:{repo_path}"
            result = subprocess.run(['git', 'show', ref], cwd=REPO, capture_output=True)
            data = result.stdout if result.returncode == 0 else None
        else:
            data = None
        if data is None:
            bad.append(f"missing: {entry['path']}")
        elif len(data) != entry['bytes'] or sha256(data).hexdigest() != entry['sha256']:
            bad.append(f"wrong bytes: {entry['path']}")
        else:
            inputs[entry['path']] = data
    if bad:
        parser.exit(2, '\n'.join(bad) + '\n')
    with TemporaryDirectory(prefix='.game628-weather-restore-', dir=HERE.parent) as temp:
        staged = Path(temp) / 'work'
        for path, data in inputs.items():
            target = staged / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        for path in OVERLAY:
            target = staged / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(HERE / path, target)
        patch = (HERE / 'host.patch').read_text(encoding='utf-8').encode('utf-8')
        subprocess.run(['git', 'apply', '--unidiff-zero', f'--directory={staged.relative_to(REPO).as_posix()}',
                        '-'], input=patch, cwd=REPO, check=True)
        subprocess.run([sys.executable, str(HERE / 'assemble-cycle.py'), str(staged)], check=True)
        (staged / '.gitignore').write_text('*\n', encoding='utf-8')
        staged.rename(WORK)
    print(f'Restored weather workspace at handoffs/{WORK.name}')

if __name__ == '__main__':
    main()
