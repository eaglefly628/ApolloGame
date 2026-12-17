"""Verify isolated replay and composition alongside a separate host change."""
from pathlib import Path
import shutil
from argparse import ArgumentParser
import tempfile
from time import monotonic
from build import BASE, HERE, read_json, inventory, transform, sha

parser=ArgumentParser(description=__doc__)
parser.add_argument('--source', type=Path, default=BASE)
BASE=parser.parse_args().source
receipt=read_json(HERE/'receipt.json')
then=monotonic()
updates=transform(BASE)
assert {p:sha(b) for p,b in updates.items()}==receipt['changes']
print('Clean replay',len(updates),'files',round(monotonic()-then,2),'s',flush=True)
with tempfile.TemporaryDirectory(dir=HERE) as tmp:
    site=Path(tmp)/'staging'
    shutil.copytree(BASE,site)
    bundle,=sorted(k for k in updates if k.startswith('assets/') and k.endswith('.js'))
    existing=(site/bundle).read_bytes()
    (site/bundle).write_bytes(b'// neighbouring scene change\n'+existing)
    altered=transform(site)
    assert altered.pop(bundle)==b'// neighbouring scene change\n'+updates[bundle]
    assert altered=={k:v for k,v in updates.items() if k!=bundle}
    for rel,data in updates.items():
        path=site/rel;path.parent.mkdir(exist_ok=True,parents=True);path.write_bytes(data)
    try:
        transform(site)
    except ValueError as e:
        assert 'Character input changed' in str(e)
    else:
        raise AssertionError('Already patched asset was applied again')
print('Serial composition and duplicate rejection PASS')
