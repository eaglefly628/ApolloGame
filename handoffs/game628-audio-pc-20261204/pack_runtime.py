"""Pack the approved local preview inputs for an internal Windows runtime review."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STREET_SITE = ('art', 'appearance-preview', 'assets', 'entry-assets', 'entry-flow',
               'scenes', 'weather-cases', 'wutong-evening.jpg')
AUDIO_MEDIA = ('activity-20261201', 'adaptive-20261201', 'play-music-20261201',
               'bank-hospital-20261201', 'ambience')
STARTER = '''@echo off
cd /d "%~dp0"
py -3 serve.py . --port 20952
pause
'''


def pack(candidate, output):
    build = json.loads((candidate/'build.json').read_text())
    roots = build['roots']
    entries = {}
    seen = set()

    def add(source, path, origin):
        dst = Path(path).as_posix()
        if dst.casefold() in seen or not source.is_file():
            raise ValueError(f'Duplicate or missing file: {dst}')
        seen.add(dst.casefold())
        entries[dst] = (source, origin)

    def tree(source, target, origin):
        if source.is_file():
            add(source, target, origin)
            return
        if not source.is_dir():
            raise FileNotFoundError(source)
        for file in sorted(source.rglob('*')):
            if file.is_file() and not file.name.startswith('.'):
                add(file, target/file.relative_to(source), origin)

    add(candidate/'build.json', 'build.json', 'audio candidate '+build['buildId'])
    add(ROOT/'handoffs/game628-unified-audio-playtest-20261201/serve.py', 'serve.py', 'audio candidate server')
    for kind, local in roots.items():
        rel = Path(local)
        folder = candidate/rel
        if kind == 'street':
            add(folder/'serve.py', rel/'serve.py', 'shop-floor G628-34f20d4b134af7a1 audio overlay')
            for sub in ('web','block-web'):
                tree(folder/sub, rel/sub, 'compiled audio candidate '+build['buildId'])
            for sub in STREET_SITE:
                tree(folder/'site'/sub, rel/'site'/sub, 'Game628 world-interaction frozen street runtime')
            for sub in AUDIO_MEDIA:
                tree(folder/'audio-files'/sub, rel/'audio-files'/sub, 'Game628 rendered audio assets')
        else:
            tree(folder/'dist', rel/'dist', 'frozen '+kind+' audio candidate '+build['buildId'])
    output.parent.mkdir(parents=True,exist_ok=True)
    rows=[]
    with ZipFile(output,'x',compression=ZIP_DEFLATED,compresslevel=4) as archive:
        for relative,(source,origin) in sorted(entries.items()):
            data=source.read_bytes()
            rows.append({'path':relative,'bytes':len(data),
                         'sha256':hashlib.sha256(data).hexdigest(),'origin':origin})
            archive.writestr(relative,data)
        starter=STARTER.replace('\n','\r\n').encode('ascii')
        archive.writestr('Start-Game628.cmd',starter)
        rows.append({'path':'Start-Game628.cmd','bytes':len(starter),
                     'sha256':hashlib.sha256(starter).hexdigest(),'origin':'audio handoff launcher'})
        archive.writestr('runtime-manifest.json',json.dumps(
            {'build':build['buildId'],'distribution':'Release-owner-approved internal game devices only; do not publish.',
             'files':rows},ensure_ascii=False,indent=2)+'\n')
    with output.open('rb') as file:
        sha = hashlib.file_digest(file,'sha256').hexdigest()
    return {'file':output.name,'bytes':output.stat().st_size,'sha256':sha,
            'build':build['buildId'],'files':len(rows)}


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('local_candidate',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    print(json.dumps(pack(args.local_candidate.expanduser().resolve(),args.output.expanduser()),indent=2))
