"""Apply the audio handoff to an isolated copy of the publisher build."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
HO = HERE.parent
REPO = HO.parent
COMBINED = HO / 'game628-first-week-combined-20261207'
ENGINE_SHA = 'daa00abb25b9891f5e2afc83cdfc463ef3749e4a'
REFERENCE = 'G628-service-audio-65bfca5f5ccdbd'


def read(file):
    return json.loads(file.read_text())


def write(file, data):
    file.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def edit(path, edits):
    contents = path.read_text()
    for old, new in edits:
        if contents.count(old) != 1:
            raise ValueError(f'{path.name}: anchor differs: {old}')
        contents = contents.replace(old, new)
    path.write_text(contents)


def install(source):
    original = HO / 'game628-service-audio-20261206'
    for file in ('service-cues.json', 'service-audio.ts'):
        shutil.copyfile(original / file, source / file)
    for file in ('route-cues.json', 'release-audio.ts'):
        shutil.copyfile(HERE / file, source / file)
    shutil.copyfile(HO / 'game628-adaptive-runtime-20261201/stem-music.ts', source / 'stem-music.ts')
    shutil.copyfile(REPO / 'public/games/game628/audio/adaptive-20261201/mix.json', source / 'stem-mix.json')
    edit(source / 'stem-music.ts', [('    });\n  }\n\n  private async start()', '    });\n    return this.loading;\n  }\n\n  private async start()')])
    edit(source / 'main.ts', [
        ("import './curtain.css';", "import './curtain.css';\nimport {ReleaseAudio,type TownAudioMessage} from './release-audio.js';"),
        ('let sound:AudioContext|undefined;', """let sound:AudioContext|undefined;
const releaseAudio=new ReleaseAudio();
function unlockReleaseAudio(event:Event){
  if(!event.isTrusted)return;
  releaseAudio.unlock();
  window.removeEventListener('pointerdown',unlockReleaseAudio,true);
  window.removeEventListener('keydown',unlockReleaseAudio,true);
}
window.addEventListener('pointerdown',unlockReleaseAudio,true);
window.addEventListener('keydown',unlockReleaseAudio,true);
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==preview.contentWindow||view.screen!=='street')return;
  const message=event.data as TownAudioMessage|undefined;
  if(message?.kind!=='game628-town-audio'||!preview.src||
      message.attempt!==new URL(preview.src).searchParams.get('entryAttempt'))return;
  if(message.route)releaseAudio.setRoute(message.route);
  else if(message.service)releaseAudio.services.dispatch(message.service);
});"""),
        ("    chosen='';\n    preview.removeAttribute", "    releaseAudio.returnToTitle();\n    chosen='';\n    preview.removeAttribute"),
        ('    volume=next;', '    volume=next;\n    releaseAudio.setVolume(next);'),
        ("  console.info('[entry:transition]'", "  releaseAudio.setOverlay(Boolean(view.overlay));\n  console.info('[entry:transition]'"),
        ("()=>{pad.dispose();engine.stop();}", "()=>{releaseAudio.dispose();pad.dispose();engine.stop();}"),
    ])
    edit(source / 'host.ts', [
        ("import town from './town.json';", """import town from './town.json';
import morningData from './morning.json';
import type {RouteSound,TownAudioMessage} from './release-audio.js';"""),
        ("  let aboard:Stop|undefined;", """  let aboard:Stop|undefined;
  const soundAttempt=new URLSearchParams(location.search).get('entryAttempt');
  const parkBounds=town.districts.find(district=>district.id==='riverside-recreation')!.range;
  let previousSound='';
  let lastMotionSound=-Infinity;
  let priorSoundX:number|undefined, priorSoundZ:number|undefined;
  let voiceUntil=-Infinity, priorNotice='';
  function routeSound(x:number,z:number,elapsed:number){
    if(!soundAttempt||parent===window)return;
    const scene=aboard?'bus':morning.room?'bakery':morning.place==='home'?'home':
      x>=parkBounds[0]!&&x<=parkBounds[1]!?'park':'street';
    if(priorSoundX!==undefined&&priorSoundZ!==undefined){
      const distance=Math.hypot(x-priorSoundX,z-priorSoundZ);
      if(distance>.003&&distance<.65)lastMotionSound=elapsed;
    }
    priorSoundX=x;priorSoundZ=z;
    const notice=morning.notice;
    if(notice!==priorNotice){
      if((scene==='bus'&&notice.startsWith('周启明：'))||
          (scene==='bakery'&&notice===morningData.lines.order))voiceUntil=elapsed+1.8;
      priorNotice=notice;
    }
    if(scene!=='bus'&&scene!=='bakery')voiceUntil=-Infinity;
    const route:RouteSound={scene,moving:elapsed-lastMotionSound<.46,
      dialogue:Boolean(crowd.speaking)||elapsed<voiceUntil};
    const stamp=JSON.stringify(route);
    if(stamp===previousSound)return;
    previousSound=stamp;
    const message:TownAudioMessage={kind:'game628-town-audio',attempt:soundAttempt,route};
    parent.postMessage(message,location.origin);
  }"""),
        ("    crowd.tick(life.state().townDay,minute,elapsed,dt,{x,y:0,z},pose);",
         "    crowd.tick(life.state().townDay,minute,elapsed,dt,{x,y:0,z},pose);\n    routeSound(x,z,elapsed);"),
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--blue-cup', action='store_true', help='Rebuild the earlier 20935-based audio comparison')
    args = parser.parse_args()
    engine = args.engine.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if subprocess.check_output(['git','rev-parse','HEAD'], cwd=engine, text=True).strip() != ENGINE_SHA:
        raise ValueError('Use the pinned publisher engine')
    if args.blue_cup:
        base_source = HO / 'game628-home-placement-20261206'
        base = HO / 'game628-first-week-integration-20261206/stage-home/dist'
        parent = 'G628-HOME-PLACEMENT-d8929a37e6d23a17'
        hashes = read(base / 'build-info.json')['files']
    else:
        base_source = COMBINED
        base = COMBINED / 'dist'
        parent = 'G628-FIRST-WEEK-R2-160bed52aeedb9d1'
        receipt = read(COMBINED / 'evidence/http-tree.json')
        if receipt['buildId'] != parent:
            raise ValueError('Publisher HTTP receipt changed')
        hashes = receipt['files']
    publisher_info = read(base / 'build-info.json')
    if publisher_info['buildId'] != parent:
        raise ValueError('Publisher baseline changed')
    for file, checksum in hashes.items():
        if sha(base / file) != checksum:
            raise ValueError(f'Publisher input changed: {file}')
    places=read(base_source / 'schedules/places.v0.1.json')['places']
    reserved=read(HO / 'game628-service-audio-20261206/service-cues.json')['places']
    if any(places[place]['stage']!='unplaced-offstage' for place in reserved):
        raise ValueError('Publisher has a physical door; consume the scene binding instead')
    output.mkdir(parents=True)
    root = output / 'build'
    source = root / 'handoffs' / base_source.name
    shutil.copytree(base_source, source, ignore=shutil.ignore_patterns('dist','evidence','.local*','__pycache__'))
    for dependency in ('game628-backstreet-camera-20261127','game628-player-foot-ik-v1',
                       'game628-player-run-20261126','game628-cat-turn-20261121'):
        (root / 'handoffs' / dependency).symlink_to(HO / dependency)
    (root / 'node_modules').symlink_to(REPO / 'node_modules')
    for directory in ('scripts','src'):
        (root / directory).symlink_to(engine / directory)
    install(source)
    env = {**os.environ,'TOWN_ENGINE_ROOT':str(engine)}
    node = REPO / 'node_modules'
    subprocess.run(['node',node / 'vite/bin/vite.js','build','--config',source / 'vite.config.mjs',
                    '--outDir',output / 'rebuilt','--emptyOutDir'],cwd=root,env=env,check=True)
    subprocess.run(['node',source / 'check-types.mjs'],cwd=root,env=env,check=True)

    dist = output / 'dist'
    shutil.copytree(base,dist)
    rebuilt = output / 'rebuilt'
    for file in ('index.html','play.html'):
        shutil.copyfile(rebuilt / file,dist / file)
    shutil.copytree(rebuilt / 'assets',dist / 'assets',dirs_exist_ok=True)
    manifest = read(HERE / 'audio-assets.json')
    for asset in manifest['assets']:
        source_file=REPO / asset['path']
        if source_file.stat().st_size != asset['bytes'] or sha(source_file) != asset['sha256']:
            raise ValueError(f"Audio asset differs: {asset['path']}")
        target=dist / source_file.relative_to(REPO / 'public')
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source_file,target)
    shutil.copyfile(HERE / 'AUDIO-CREDITS.md', dist / 'games/game628/audio/AUDIO-CREDITS.md')

    files = {file.relative_to(dist).as_posix():sha(file) for file in sorted(dist.rglob('*'))
             if file.is_file() and file.name != 'build-info.json'}
    delta = {file:checksum for file, checksum in files.items() if hashes.get(file) != checksum}
    replaced = delta.keys() & hashes.keys()
    if replaced != {'index.html','play.html'} or hashes.keys() - files.keys() - {'build-info.json'}:
        raise ValueError(f'Unexpected changes to frozen publisher files: {sorted(replaced)}')
    digest = hashlib.sha256(json.dumps(files,sort_keys=True).encode()).hexdigest()
    info = {'buildId':'G628-RELEASE-AUDIO-'+digest[:16],'staticSha256':digest,
            'baseBuild':parent,'audioReference':REFERENCE,'engine':ENGINE_SHA,
            'serviceBindings':dict.fromkeys(reserved),'files':files}
    write(dist / 'build-info.json',info)
    write(output / 'intake.json',{**{key:value for key,value in info.items() if key!='files'},'delta':delta})
    print(info['buildId'],flush=True)


if __name__ == '__main__':
    main()
