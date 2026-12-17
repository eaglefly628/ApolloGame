"""Apply the R5 project-side changes to the exact frozen R4 static tree."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

EXPECTED = '6c272fa1dc2eb8b5d5031bfcff4b82d8f75ed1d453eab117c4f30e6c4c9d3f67'
HELPER = 'assets/step-driver-628.mjs'
DRIVER_SHA = 'b6f2f17fd79d725a490a70dd74c19e13f3ba060338d4f70b7ec09db016998877'
sha = lambda data: hashlib.sha256(data).hexdigest()


def fingerprint(root):
    files = {p.relative_to(root).as_posix(): sha(p.read_bytes()) for p in root.rglob('*')
             if p.is_file() and p != root / 'build-info.json'}
    return sha(json.dumps(files, sort_keys=True).encode())


def build(parent, output):
    info = json.loads((parent / 'build-info.json').read_text())
    if info['fingerprint'] != EXPECTED or fingerprint(parent) != EXPECTED:
        raise ValueError('The input tree must match the verified port 23710 fingerprint')
    if sha((parent / HELPER).read_bytes()) != DRIVER_SHA:
        raise ValueError('The active R4 driver changed')
    page = (parent / 'play.html').read_text()
    street, = [name for name in info['tapR4']['changes'] if name.endswith('.js') and '/'+name in page]
    if 'from"./step-driver-628.mjs"' not in (parent / street).read_text():
        raise ValueError('The ordinary street entry does not import the R4 driver')
    helper = Path(__file__).with_name('step-driver.mjs').read_bytes()
    subprocess.run(['node','--input-type=module','--check'],input=helper,check=True)
    if output.exists() or output.is_relative_to(parent):
        raise ValueError('Choose a new isolated output directory')
    subprocess.run(['cp','-cR',str(parent),str(output)],check=True)
    path = output / HELPER
    path.unlink()
    path.write_bytes(helper)
    for entry in info.get('files', []):
        if entry['path'] == HELPER:
            entry.update(bytes=len(helper),sha256=sha(helper))
    digest = fingerprint(output)
    info.update(buildId=f'G628-TAP-R5-{digest[:16]}',fingerprint=digest,
                tapR5={'parent':EXPECTED,'changes':{HELPER:sha(helper)}})
    (output/'build-info.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
    print(info['buildId'],digest)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('parent',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    build(args.parent.resolve(),args.output.resolve())
