"""Swap only the bus presentation module of the frozen 22028 candidate."""
import json
from pathlib import Path
import runpy
import shutil
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PARENT = 'G628-BUS-AUDIO-5d567113abf14a55'
EXPECTED = '5d567113abf14a552a4eccb573a498e21e3e43c88dd90b5d3c114550decb4417'
FILE = 'assets/g628-bus-audio.mjs'
TOOLS = runpy.run_path(str(HERE.parent/'game628-bus-audio-20261212/package_tools.py'))


def prepare(base, out):
    meta = json.loads((base/'build-info.json').read_text(encoding='utf-8'))
    before = TOOLS['files'](base)
    if meta['buildId'] != PARENT or TOOLS['fingerprint'](before) != EXPECTED:
        raise ValueError('Use the frozen 22028 snapshot')
    if out.exists():
        raise ValueError('Choose a fresh output directory')
    shutil.copytree(base, out, copy_function=shutil.copy2)
    TOOLS['bundle'](ROOT, HERE/'bus-audio.ts', out/FILE)
    after = TOOLS['files'](out)
    if before.keys() != after.keys() or {p for p in before if before[p] != after[p]} != {FILE}:
        raise ValueError('Unexpected package changes')
    fingerprint = TOOLS['fingerprint'](after)
    build = 'G628-BUS-CUE-'+fingerprint[:16]
    meta.update(buildId=build, fingerprint=fingerprint, busCueParent=PARENT)
    TOOLS['write_manifest'](out/'build-info.json', meta)
    print(json.dumps({'parent':PARENT,'build':build,'fingerprint':fingerprint,
                      'delta':{FILE:{'before':before[FILE],'after':after[FILE]}}},indent=2))


if __name__ == '__main__':
    prepare(*(Path(part).expanduser().resolve() for part in sys.argv[1:]))
