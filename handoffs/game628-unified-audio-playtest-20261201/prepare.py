"""Assemble one same-origin Wutong playtest from the verified local audio candidates."""
from concurrent.futures import ThreadPoolExecutor
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location(
    'audio_prepare', HERE.parent / 'game628-activity-audio-20261201/prepare-shop.py'
)
audio_prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audio_prepare)
edit = audio_prepare.edit

INPUTS = {
    'street': ('shop-final', 'game628-shop-floor-20261201'),
    'board': ('board-final', 'game628-street-boardclub-20261201'),
    'fishing': ('fish', 'game628-fishing-polish-20261128'),
    'bus': ('bus-final', 'game628-town-circulation-slice-20261201'),
}


def copy_candidate(source_root, root, name):
    root.mkdir()
    shutil.copytree(source_root / 'handoffs' / name, root / 'handoffs' / name, symlinks=True,
                    ignore=shutil.ignore_patterns('web', 'block-web', 'dist', 'evidence', '__pycache__'))
    for dependency in ('src', 'node_modules', 'public', 'scripts', 'package.json', 'tsconfig.json', 'games'):
        source = source_root / dependency
        if source.exists():
            (root / dependency).symlink_to(source.resolve())
    sibling = 'game628-unified-appearance-20261126'
    if (source_root / 'handoffs' / sibling).exists():
        (root / 'handoffs' / sibling).symlink_to((source_root / 'handoffs' / sibling).resolve())
    return root / 'handoffs' / name


def patch_street(street):
    for src, dst in [('layout.ts', 'activity-layout.ts'), ('overlay.ts', 'activity-overlay.ts'),
                     ('places.json', 'activity-places.json'), ('activity.css', 'activity.css')]:
        shutil.copyfile(HERE / src, street / dst)
    edit(street, 'main.ts', [
        ("  const shop=params.get('shop');", "  const shop=params.get('shop') ?? 'milk-tea';"),
        ("  if(event.origin!==location.origin||event.source!==preview.contentWindow||event.data?.kind!=='game628-shop-modal')return;",
         "  if(event.origin!==location.origin||event.source!==preview.contentWindow)return;\n"
         "  if(event.data?.kind==='game628-activity-modal') {\n"
         "    entry.dataset.activityModal=String(event.data.open===true);\n"
         "    return;\n"
         "  }\n"
         "  if(event.data?.kind!=='game628-shop-modal')return;"),
        ("  if(shop)streetUrl.searchParams.set('shop',shop);",
         "  if(shop)streetUrl.searchParams.set('shop',shop);\n"
         "  if(params.has('audio-probe'))streetUrl.searchParams.set('audio-probe','');"),
        ("  if(event.defaultPrevented || event.isComposing)return;",
         "  if(event.defaultPrevented || event.isComposing || preview.contentDocument?.querySelector('#activity-modal[open]'))return;"),
    ])
    edit(street, 'style.css', [
        ("#entry[data-shop-modal=true] #chrome {visibility:hidden;}",
         "#entry[data-shop-modal=true] #chrome {visibility:hidden;}\n"
         "#entry[data-activity-modal=true][data-screen=street] {grid-template-rows:minmax(0,1fr);}\n"
         "#entry[data-activity-modal=true] #chrome {display:none;}"),
    ])
    edit(street, 'prototype/index.html', [
        ('<div id="world-prompt"></div>', '<div id="world-prompt"></div>'
         '<dialog id="activity-modal" aria-labelledby="activity-heading">'
         '<div id="activity-bar"></div><iframe id="activity-frame" title="梧桐镇玩法" allow="autoplay"></iframe></dialog>'),
    ])
    edit(street, 'host.ts', [
        ("import {CandidateAudio} from './candidate-audio.js';",
         "import {CandidateAudio} from './candidate-audio.js';\n"
         "import {activityOverlay} from './activity-overlay.js';\nimport './activity.css';"),
        (" const audio = inheritedAudio ?? new CandidateAudio();",
         " const audio = inheritedAudio ?? new CandidateAudio();\n const activity = activityOverlay(audio);"),
        (" const interactionBlocked=()=>stopped||transitioning", " const interactionBlocked=()=>stopped||transitioning||activity.open"),
        ("    if(!point.destination || !active) return;",
         "    if(!point.destination || !active) return;\n"
         "    if(point.destination.startsWith('activity:')) {\n"
         "      const street=active;\n"
         "      stage.focus({preventScroll:true});\n"
         "      activity.enter(point.destination.slice('activity:'.length),()=>{\n"
         "        street.engine.stop();\n"
         "        return ()=>{ if(!stopped && active===street) street.engine.start(); };\n"
         "      });\n"
         "      return;\n"
         "    }"),
        ("()=>{stopped=true;if(!inheritedAudio)audio.dispose();", "()=>{stopped=true;activity.dispose();if(!inheritedAudio)audio.dispose();"),
    ])
    edit(street, 'world-interaction.ts', [
        ("import pointsFile from './points.json';",
         "import pointsFile from './points.json';\nimport activityPlaces from './activity-places.json';\n"
         "import {activitySign} from './activity-layout.js';"),
        ("'inspect'|'shop';", "'inspect'|'shop'|'activity';"),
        ("const points: Point[] = [...pointsFile as Point[], ...displays.map(display=>{",
         "const points: Point[] = [...pointsFile as Point[], ...activityPlaces.map(place=>({\n"
         "  id:place.id,scene:'crowd-street',name:place.title,action:'activity' as const,x:place.x,y:place.y,\n"
         "  destination:'activity:'+place.key,radius:1.38,exitRadius:1.55,minDot:.32,enabled:true,priority:2,\n"
         "})), ...displays.map(display=>{"),
        ("inspect:'查看',shop:'查看'", "inspect:'查看',shop:'查看',activity:'前往'"),
        ("  if (!entries.length) return;",
         "  if (!entries.length) return;\n"
         "  if(scene==='crowd-street') for(const place of activityPlaces) {\n"
         "    blueprint.entities[place.id+'-marker']={\n"
         "      Transform3D:{x:place.x,y:0,z:place.y},\n"
         "      WorldUI3D:{offsetY:1.42,node:activitySign(place.id,place.title)},\n"
         "    };\n"
         "  }"),
        ("  let prior = '';", "  let prior = '';\n  let pendingActivity: Point|undefined;"),
        ("view=current;prior='';candidate='~';", "view=current;prior='';pendingActivity=undefined;candidate='~';"),
        ("      if(!selected){prior='';closing=false;close();return;}",
         "      if(!selected){\n"
         "        prior='';closing=false;close();\n"
         "        const destination=pendingActivity;pendingActivity=undefined;\n"
         "        if(destination && !blocked())switchTo(destination);\n"
         "        return;\n"
         "      }"),
        ("      if(selected.destination){cancel();switchTo(selected);return;}",
         "      if(selected.destination){\n"
         "        cancel();\n"
         "        if(selected.action==='activity')pendingActivity=selected;\n"
         "        else switchTo(selected);\n"
         "        return;\n"
         "      }"),
    ])


def patch_activity(kind, folder):
    edit(folder, 'candidate-audio.ts', [
        ("  volume = .65;", """  volume = .65;

  constructor() {
    const level = new URLSearchParams(location.search).get('audio-level');
    if (level !== null && level.trim() && Number.isFinite(Number(level))) {
      this.volume = Math.max(0, Math.min(1, Number(level)));
    }
  }"""),
    ])
    if kind == 'board':
        edit(folder, 'host.ts', [
            ("onExit: showReturn", """onExit: () => {
    if (window.parent !== window) parent.postMessage({kind:'game628-activity-exit'},location.origin);
    else showReturn();
  }"""),
        ])
    elif kind == 'fishing':
        edit(folder, 'host.ts', [
            ("fetch('/prototype.json')", "fetch(import.meta.env.BASE_URL+'prototype.json')"),
            ("  const index = parseAssetIndex(config.assetIndex);",
             "  for (const item of config.assetIndex.assets) if (item.path?.startsWith('/art/')) {\n"
             "    item.path = import.meta.env.BASE_URL + item.path.slice(1);\n"
             "  }\n"
             "  const index = parseAssetIndex(config.assetIndex);"),
            ("  const ui = mountUI(document.getElementById('root')!, resolveBindings(layout, source), {}, theme, queue);",
             "  const ui = mountUI(document.getElementById('root')!, resolveBindings(layout, source), {}, theme, {\n"
             "    enqueueAction(action,value) {\n"
             "      if(action==='fishing.exit' && parent!==window) parent.postMessage({kind:'game628-activity-exit'},location.origin);\n"
             "      else queue.enqueueAction(action,value);\n"
             "    },\n"
             "  });"),
        ])
    else:
        edit(folder, 'host.ts', [
            ("assets.register({key,src,kind:'model'});",
             "assets.register({key,src:import.meta.env.BASE_URL+src.replace(/^\\//,''),kind:'model'});"),
        ])
        edit(folder, 'stream.ts', [
            ("  const r=await fetch(url,{signal});", "  const r=await fetch(import.meta.env.BASE_URL+url.replace(/^\\//,''),{signal});"),
        ])


def build(kind, folder, town_engine):
    root = folder.parents[1]
    env = dict(os.environ)
    if kind == 'bus':
        env['TOWN_ENGINE_ROOT'] = str(town_engine)
    if kind in ('street', 'board'):
        subprocess.run([root/'node_modules/.bin/tsc', '--noEmit', '-p', folder/'tsconfig.json'], cwd=root, check=True)
    if kind == 'bus':
        subprocess.run(['node', folder/'check-types.mjs'], cwd=root, env=env, check=True)
    modes = [('title','/'), ('production','/')] if kind == 'street' else [('production', f'/activities/{kind}/')]
    for mode, base in modes:
        subprocess.run([root/'node_modules/.bin/vite','build','--config',folder/'vite.config.mjs',
                        '--mode',mode,'--base',base], cwd=root, env=env, check=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('verified_audio_candidates', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    source = args.verified_audio_candidates.expanduser().resolve()
    output = args.output.expanduser().resolve()
    town_default = audio_prepare.PROJECT / 'handoffs/game628-town-circulation-slice-20261201/.local-engine-root'
    town_engine = Path(os.environ.get('TOWN_ENGINE_ROOT') or town_default.read_text().strip())
    output.mkdir(parents=True)
    folders = {}
    for kind,(subdir,name) in INPUTS.items():
        folder = copy_candidate(source/subdir,output/kind,name)
        folders[kind] = folder
        if kind == 'street':
            patch_street(folder)
        else:
            patch_activity(kind,folder)
    with ThreadPoolExecutor(max_workers=2) as pool:
        tasks = [pool.submit(build,kind,folder,town_engine) for kind,folder in folders.items()]
        for task in tasks:
            task.result()

    digest = hashlib.sha256()
    for kind, folder in folders.items():
        directories = ('web','block-web') if kind == 'street' else ('dist',)
        for block in directories:
            for file in sorted((folder/block).rglob('*')):
                if file.is_file():
                    digest.update(f'{kind}/{file.relative_to(folder)}\0'.encode())
                    digest.update(hashlib.sha256(file.read_bytes()).digest())
    index = {'buildId': 'G628-unified-audio-' + digest.hexdigest()[:14],
             'roots': {kind: str(path.relative_to(output)) for kind,path in folders.items()}}
    (output/'build.json').write_text(json.dumps(index,indent=2)+'\n')
    print(index['buildId'],flush=True)


if __name__ == '__main__':
    main()
