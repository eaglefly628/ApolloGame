"""Restore the hash-verified internal runtime bundle into this checkout (stdlib only)."""
from pathlib import Path, PurePosixPath
import argparse
import hashlib
import json
import zipfile

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent


def safe_target(root, name):
    relative = PurePosixPath(name)
    if relative.is_absolute() or '..' in relative.parts or '\\' in name or ':' in name:
        raise ValueError(f'Unsafe destination: {name}')
    target = root.joinpath(*relative.parts)
    if not target.resolve().is_relative_to(root.resolve()):
        raise ValueError(f'Destination escapes checkout: {name}')
    return target


def digest(data):
    return hashlib.sha256(data).hexdigest()


def restore(bundle, root=REPO, check_only=False):
    manifest = json.loads((HERE / 'runtime-assets.json').read_text(encoding='utf-8'))
    identity = json.loads((HERE / 'BUNDLE.json').read_text(encoding='utf-8'))
    if bundle.stat().st_size != identity['bytes'] or digest(bundle.read_bytes()) != identity['sha256']:
        raise ValueError('Bundle byte count or SHA-256 mismatch')
    pending = []
    with zipfile.ZipFile(bundle) as archive:
        if json.loads(archive.read('runtime-assets.json')) != manifest:
            raise ValueError('Embedded manifest differs from this source revision')
        for item in manifest['files']:
            target = safe_target(root, item['path'])
            data = archive.read(item['object'])
            if len(data) != item['bytes'] or digest(data) != item['sha256']:
                raise ValueError(f'Invalid object: {item["path"]}')
            if target.exists() and target.read_bytes() != data:
                raise ValueError(f'Refusing to replace a different existing file: {item["path"]}')
            pending.append((target, data))
    # Validate the entire input before writing any destination.
    if not check_only:
        for target, data in pending:
            safe_target(root, target.relative_to(root).as_posix())
            if target.exists():
                if target.read_bytes() != data:
                    raise ValueError(f'Destination changed during restore: {target.relative_to(root)}')
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            try:
                with target.open('xb') as out:
                    out.write(data)
            except FileExistsError:
                if target.read_bytes() != data:
                    raise ValueError(f'Destination appeared during restore: {target.relative_to(root)}')
        # Report success only after checking the installed bytes again. This does
        # not lock out editors after return; the launcher also checks every run.
        for target, data in pending:
            safe_target(root, target.relative_to(root).as_posix())
            if target.read_bytes() != data:
                raise ValueError(f'Destination changed before final verification: {target.relative_to(root)}')
    print(f'Verified {len(pending)} destinations; ' + ('check only' if check_only else 'restored without replacing existing files'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    restore(args.bundle, check_only=args.check)
