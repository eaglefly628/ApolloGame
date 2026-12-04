"""Attach sound to committed stop, door and rider states in an isolated transit build."""
import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
SPEC = importlib.util.spec_from_file_location('prepare_shop', HERE / 'prepare-shop.py')
shop = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(shop)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate_root', type=Path)
    args = parser.parse_args()
    output = args.candidate_root.expanduser().resolve()
    name = 'game628-town-circulation-slice-20261201'
    source = shop.PROJECT / 'handoffs' / name
    engine = Path(os.environ.get('TOWN_ENGINE_ROOT') or (source / '.local-engine-root').read_text().strip()).resolve()
    output.mkdir(parents=True)
    (output / 'handoffs').mkdir()
    for name_at_root, target in (
        ('src', engine / 'src'), ('scripts', shop.PROJECT / 'scripts'),
        ('node_modules', shop.PROJECT / 'node_modules'), ('package.json', shop.PROJECT / 'package.json'),
    ):
        (output / name_at_root).symlink_to(target)
    candidate = output / 'handoffs' / name
    candidate.mkdir()
    for file in ('index.html', 'host.ts', 'stream.ts', 'transit.ts', 'town.json', 'planner.v0.json',
                 'bus-assembly.json', 'vite.config.mjs', 'check-types.mjs'):
        shutil.copyfile(source / file, candidate / file)
    for src, target in (
        (HERE / 'candidate-audio.ts', 'candidate-audio.ts'),
        (HERE / 'effects.json', 'audio-new-effects.json'),
        (shop.AUDIO / 'effects.json', 'audio-base-effects.json'),
        (shop.AUDIO / 'activity-20261201/voices.json', 'audio-new-voices.json'),
        (HERE / 'serve-activity.py', 'serve-activity.py'),
    ):
        shutil.copyfile(src, candidate / target)
    (candidate / 'public').symlink_to(source / 'public')
    (candidate / 'audio-files').symlink_to(shop.AUDIO)
    shop.edit(candidate, 'host.ts', [
        ("import {Engine}", "import {CandidateAudio} from './candidate-audio.js';\nimport {Engine}"),
        ("  const root=document.getElementById('root')!;\n  let stage:HTMLElement;", "  const root=document.getElementById('root')!;\n"
         "  const audio=new CandidateAudio();\n"
         "  for(const event of ['keydown','pointerdown']) window.addEventListener(event,()=>audio.unlock(),{capture:true});\n"
         "  let stage:HTMLElement;"),
        ("    if(busEvents.length>160)busEvents.shift();", """    if(busEvents.length>160)busEvents.shift();
    if(event==='wait')audio.play('ui.confirm',.78);
    if(event==='board'){audio.play('bus.stop-jingle',.78);audio.background('','bus-cabin');}
    if(event==='alight'){audio.background();audio.play('footstep.stone.1',.72);}
    if(event==='arrive'&&(near?.id===station||aboard))audio.play('bus.arrive');
    if(event==='depart'&&(near?.id===station||aboard))audio.play('bus.depart');"""),
        ("    pose=next;", """    if(next.clip!==pose.clip&&(near?.id===next.station||aboard||crossing)){
      if(next.clip==='Doors_Open')audio.play('bus.door-open');
      if(next.clip==='Doors_Close')audio.play('bus.door-close');
    }
    pose=next;"""),
        ("    if(disposed)return;disposed=true;off();engine.stop();keyboard.dispose();",
         "    if(disposed)return;disposed=true;audio.dispose();off();engine.stop();keyboard.dispose();"),
    ])
    env = dict(os.environ, TOWN_ENGINE_ROOT=str(engine))
    subprocess.run(['node', candidate / 'check-types.mjs'], cwd=output, env=env, check=True)
    subprocess.run([output / 'node_modules/.bin/vite', 'build', '--config', candidate / 'vite.config.mjs'],
                   cwd=output, env=env, check=True)
    print(candidate, flush=True)


if __name__ == '__main__':
    main()
