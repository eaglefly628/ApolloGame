"""Create a new isolated runtime with the separately owned frozen engine dependency."""
from pathlib import Path
import argparse
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent


def run(*args):
    subprocess.run(args, cwd=REPO, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine_bundle', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    dependency = json.loads((HERE / 'ENGINE-DEPENDENCY.json').read_text(encoding='utf-8'))
    bundle = args.engine_bundle.resolve()
    destination = args.destination.resolve()
    if destination.exists():
        raise SystemExit('Destination already exists; refusing to alter another checkout')
    if bundle.stat().st_size != dependency['bytes'] or hashlib.sha256(bundle.read_bytes()).hexdigest() != dependency['sha256']:
        raise SystemExit('Engine bundle does not match the reviewed dependency')
    manifest_bytes = (HERE / 'SOURCE-MANIFEST.json').read_bytes()
    source = json.loads(manifest_bytes)
    payload = []
    for item in source['files']:
        relative = Path(item['path'])
        if relative.is_absolute() or '..' in relative.parts or ':' in item['path'] or '\\' in item['path']:
            raise SystemExit('Unsafe source manifest path')
        path = REPO / relative
        if not path.resolve().is_relative_to(REPO.resolve()):
            raise SystemExit('Source symlink escapes checkout')
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != item['sha256']:
            raise SystemExit(f'Source has local changes: {relative}; use a clean review checkout')
        payload.append((relative, data))
    # Freeze the verified source bytes before the slower fetch/checkout; another
    # local editor cannot change what this prepared candidate receives mid-run.
    payload.append((HERE.relative_to(REPO) / 'SOURCE-MANIFEST.json', manifest_bytes))
    run('git', 'bundle', 'verify', str(bundle))
    run('git', 'fetch', str(bundle), dependency['ref'])
    fetched = subprocess.check_output(['git', 'rev-parse', 'FETCH_HEAD'], cwd=REPO, text=True).strip()
    if fetched != dependency['head']:
        raise SystemExit('Fetched dependency head mismatch')
    run('git', 'worktree', 'add', '--detach', str(destination), dependency['head'])
    for relative, data in payload:
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    print(f'Created isolated source candidate: {destination}')
    print('Next: cd there, npm ci, restore the matching runtime ZIP, and run play.mjs garden.')
