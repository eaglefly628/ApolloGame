"""Verify a restored internal Game628 runtime against its per-file SHA-256 index."""
import argparse
import hashlib
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('runtime_root', type=Path)
    args = parser.parse_args()
    root = args.runtime_root.resolve()
    manifest = json.loads((root/'runtime-manifest.json').read_text(encoding='utf-8'))
    files = manifest['files']
    for entry in files:
        target = (root/entry['path']).resolve()
        if not target.is_relative_to(root) or not target.is_file():
            raise SystemExit(f"Missing file: {entry['path']}")
        with target.open('rb') as source:
            digest = hashlib.file_digest(source,'sha256').hexdigest()
        if target.stat().st_size != entry['bytes'] or digest != entry['sha256']:
            raise SystemExit(f"File fingerprint mismatch: {entry['path']}")
    build = json.loads((root/'build.json').read_text(encoding='utf-8'))
    if manifest['build'] != build['buildId']:
        raise SystemExit('Build fingerprint mismatch')
    print(f"{build['buildId']}: verified {len(files)} files")


if __name__ == '__main__':
    main()
