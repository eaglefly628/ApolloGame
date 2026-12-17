"""Apply the two committed transit hooks to a frozen local 21460 copy."""
import json
from pathlib import Path
import re
import shutil
import sys

from package_tools import bundle, digest, files, fingerprint, write_manifest

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
EXPECTED = '8031d529a3a3ba2d9f6a5437f020e45e84e6b652c3aa6070219d374a59f9d49c'


def replace(body, old, new, count=1):
    if body.count(old) != count:
        raise ValueError(f'Expected {count} source anchors: {old}')
    return body.replace(old, new)


def module(page, prefix):
    return re.findall(f'src="/assets/({prefix}-[\\w-]+\\.js)"', page)[0]


def prepare(base, output):
    meta = json.loads((base/'build-info.json').read_text(encoding='utf-8'))
    before = files(base)
    if meta['buildId'] != 'G628-WALK-TRAVEL-8031d529a3a3ba2d' or fingerprint(before) != EXPECTED:
        raise ValueError('Wrong frozen 21460 input')
    shutil.copytree(base, output)
    assets = output / 'assets'
    bundle(REPO, HERE/'bus-audio.ts', assets/'g628-bus-audio.mjs')
    index = output / 'index.html'
    title = module(index.read_text(), 'title')
    title_code = (assets/title).read_text()
    title_code = replace(title_code, 'let B=65,R="",L="",N=0,I;',
                         'let B=65,R="",L="",N=0,I;const transportAudio=bindBusAudio(b,B);')
    title_code = replace(title_code, '(B=i,(u=S.querySelector("#gain input"))',
                         '(B=i,transportAudio.setVolume(i),(u=S.querySelector("#gain input"))')
    title_code = 'import {bindBusAudio} from "./g628-bus-audio.mjs";\n' + title_code
    new_title = 'title-bus-audio-'+digest(title_code.encode())[:12]+'.js'
    (assets/new_title).write_text(title_code)
    index.write_text(replace(index.read_text(), title, new_title))

    play = output / 'play.html'
    town = module(play.read_text(), 'town')
    town_code = (assets/town).read_text()
    town_code = replace(town_code, 'Ye("board",F.stop.id)', 'Ye("board",F.stop.id),postBusAudio("board")')
    town_code = replace(town_code, 'Ye("alight",F.stop.id)', 'Ye("alight",F.stop.id),postBusAudio("alight")')
    town_code = 'import {postBusAudio} from "./g628-bus-audio.mjs";\n' + town_code
    physics, = set(re.findall(r'physics-[\w-]+\.js', town_code))
    tag = digest(town_code.encode())[:12]
    new_town, new_physics = f'town-bus-audio-{tag}.js', f'physics-bus-audio-{tag}.js'
    (assets/new_town).write_text(replace(town_code, physics, new_physics, count=2))
    (assets/new_physics).write_text(replace((assets/physics).read_text(), town, new_town))
    play.write_text(replace(play.read_text(), town, new_town))

    manifest = json.loads((HERE/'assets.json').read_text())
    for relative, checksum in manifest.items():
        path = Path('games/game628/audio') / relative
        data = (REPO/'public'/path).read_bytes()
        if digest(data) != checksum:
            raise ValueError(f'Approved audio differs: {relative}')
        target = output/path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    after = files(output)
    checksum = fingerprint(after)
    build = 'G628-BUS-AUDIO-'+checksum[:16]
    delta = {p: {'before':before.get(p),'after':v} for p,v in after.items() if before.get(p)!=v}
    if delta.keys() & before.keys() != {'index.html','play.html'} or before.keys() - after.keys():
        raise ValueError('Unexpected frozen file changes')
    meta.update(buildId=build, fingerprint=checksum, busAudioParent=meta['buildId'])
    write_manifest(output/'build-info.json', meta)
    print(json.dumps({'base':meta['busAudioParent'],'build':build,'fingerprint':checksum,'delta':delta}, indent=2))


if __name__ == '__main__':
    prepare(*(Path(part).expanduser().resolve() for part in sys.argv[1:]))
