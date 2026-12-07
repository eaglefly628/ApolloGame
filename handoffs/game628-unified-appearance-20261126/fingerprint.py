"""Identify this checkout's built entry, editor, street and verified runtime inputs."""
from hashlib import file_digest, sha256
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def build_identity():
    files = {}
    manifest = json.loads((HERE / 'runtime-inputs.json').read_text())
    for item in manifest['files']:
        path = ROOT / item['path']
        if not path.is_file():
            raise SystemExit(f"Runtime input missing: {item['path']}")
        with path.open('rb') as stream:
            digest = file_digest(stream, 'sha256').hexdigest()
        if digest != item['sha256'] or path.stat().st_size != item['bytes']:
            raise SystemExit(f"Runtime input changed: {item['path']}")
        files[item['path']] = digest
    for directory, entry in (
        ('web', 'index.html'), ('editor-web', 'editor.html'),
        ('block-web', 'prototype/index.html'), ('site/entry-flow', 'default.json'),
        ('site/appearance-preview/scenes', 'avatar-studio.json'),
    ):
        folder = HERE / directory
        if not (folder / entry).is_file():
            raise SystemExit(f'Build or restore {directory}/{entry} before starting.')
        for path in sorted(folder.rglob('*')):
            if path.is_file():
                with path.open('rb') as stream:
                    files[path.relative_to(ROOT).as_posix()] = file_digest(stream, 'sha256').hexdigest()
    digest = sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
    return {'buildId': 'G628-SWITCH-12-FACE-' + digest[:16], 'sha256': digest, 'files': files}


if __name__ == '__main__':
    build = build_identity()
    (HERE / 'build-info.json').write_text(json.dumps(build, indent=2) + '\n')
    print(build['buildId'], build['sha256'])
