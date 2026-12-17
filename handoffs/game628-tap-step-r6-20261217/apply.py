"""Apply the R5 project-side changes to the exact frozen R5 static tree."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

EXPECTED = '7fae77f744de1cd05e151e07a3ab5f49e6483c26306e536eb48bdb4573200a56'
HELPER = 'assets/step-driver-628.mjs'
DRIVER_SHA = 'c268a2cd5f39dd1553780558f61c7912241f0ad3d13d9cff1b7acb0f5490e1db'
sha = lambda data: hashlib.sha256(data).hexdigest()


def fingerprint(root):
    files = {p.relative_to(root).as_posix(): sha(p.read_bytes()) for p in root.rglob('*')
             if p.is_file() and p != root / 'build-info.json'}
    return sha(json.dumps(files, sort_keys=True).encode())


def build(parent, output):
    info = json.loads((parent / 'build-info.json').read_text())
    if info['fingerprint'] != EXPECTED or fingerprint(parent) != EXPECTED:
        raise ValueError('The input tree must match the verified port 23717 fingerprint')
    if sha((parent / HELPER).read_bytes()) != DRIVER_SHA:
        raise ValueError('The active R5 driver changed')
    page = (parent / 'play.html').read_text()
    street, = [name for name in info['tapR4']['changes'] if name.endswith('.js') and '/'+name in page]
    if 'from"./step-driver-628.mjs"' not in (parent / street).read_text():
        raise ValueError('The ordinary street entry does not import the R5 driver')
    town = (parent / street).read_text()
    replacements = {
        ' if(!pivotFrame){\n  const root=Rn(n),from=stationaryPose??pose,rotation=new rt().setFromAxisAngle(Jg,angle);':
        ' if(!pivotFrame||pivotFrame.heading!==tap.turn.to||pivotFrame.yaw!==tap.turn.from){\n'
        '  const root=Rn(n),from=stationaryPose??pose,rotation=new rt().setFromAxisAngle(Jg,angle);',
        'pivotFrame={from,to,support:tap.turn.support};':
        'pivotFrame={from,to,support:tap.turn.support,heading:tap.turn.to,yaw:tap.turn.from};',
        ' Q2(e.hips,legs,targets);\n}\nconst legs=':
        ' Q2(e.hips,legs,targets);\n stationaryPose=current();\n}\nconst legs=',
    }
    for old,new in replacements.items():
        if town.count(old)!=1:
            raise ValueError(f'Expected one R5 pivot anchor: {old}')
        town=town.replace(old,new,1)
    helper = Path(__file__).with_name('step-driver.mjs').read_bytes()
    changes = {HELPER:helper,street:town.encode()}
    for data in changes.values():
        subprocess.run(['node','--input-type=module','--check'],input=data,check=True)
    if output.exists() or output.is_relative_to(parent):
        raise ValueError('Choose a new isolated output directory')
    subprocess.run(['cp','-cR',str(parent),str(output)],check=True)
    for name,data in changes.items():
        path = output / name
        path.unlink()
        path.write_bytes(data)
        for entry in info.get('files', []):
            if entry['path'] == name:
                entry.update(bytes=len(data),sha256=sha(data))
    digest = fingerprint(output)
    info.update(buildId=f'G628-TAP-R6-{digest[:16]}',fingerprint=digest,
                tapR6={'parent':EXPECTED,'changes':{name:sha(data) for name,data in changes.items()}})
    (output/'build-info.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
    print(info['buildId'],digest)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('parent',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    build(args.parent.resolve(),args.output.resolve())
