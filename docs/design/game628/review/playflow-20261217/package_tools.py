"""Fingerprint the Game 628 preview tree, keeping output local to this review."""
import hashlib
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
H = Path(os.environ['G628_HANDOFFS']).resolve() if 'G628_HANDOFFS' in os.environ else HERE.parents[4] / 'handoffs'

def files(root):
    return {p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(root.rglob('*')) if p.is_file() and p.name != 'build-info.json'}

def fingerprint(root):
    return hashlib.sha256(json.dumps(files(root),sort_keys=True).encode()).hexdigest()

def read(path):
    return json.loads(path.read_text())

def write(path, item):
    path.write_text(json.dumps(item,ensure_ascii=False,indent=2)+'\n')

def verify(root):
    record=read(root/'build-info.json')
    if root.name != record['buildId'] or fingerprint(root) != record['fingerprint']:
        raise ValueError(f'Package identity mismatch: {root}')
    return record
