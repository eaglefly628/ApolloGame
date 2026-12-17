"""Derive an audio-only copy of the playable shop-floor candidate."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
NAME = 'game628-shop-floor-20261201'
AUDIO = PROJECT / 'public/games/game628/audio'


def replace(source, anchor, text):
    if source.count(anchor) != 1:
        raise ValueError('Audio attachment anchor changed: ' + anchor[:100])
    return source.replace(anchor, text)


def edit(folder, name, changes):
    path = folder / name
    source = path.read_text()
    for before, after in changes:
        source = replace(source, before, after)
    path.write_text(source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('shop_checkout', type=Path)
    parser.add_argument('candidate_root', type=Path)
    args = parser.parse_args()
    shop = args.shop_checkout.resolve()
    output = args.candidate_root.expanduser().resolve()
    source = shop / 'handoffs' / NAME
    expected = json.loads((source / 'build-info.json').read_text())['buildId']
    if expected != 'G628-34f20d4b134af7a1':
        raise ValueError(f'Expected verified shop build, found {expected}')
    output.mkdir(parents=True)
    (output / 'handoffs').mkdir()
    for stem in ('src', 'scripts', 'node_modules', 'tsconfig.json', 'package.json'):
        (output / stem).symlink_to((shop / stem).resolve())
    appearance = 'game628-unified-appearance-20261126'
    (output / 'handoffs' / appearance).symlink_to((shop / 'handoffs' / appearance).resolve())
    candidate = output / 'handoffs' / NAME
    shutil.copytree(source, candidate, symlinks=True, ignore=shutil.ignore_patterns('web', 'block-web', 'evidence'))
    for src, target in (
        (HERE / 'candidate-audio.ts', 'candidate-audio.ts'),
        (HERE / 'effects.json', 'audio-new-effects.json'),
        (AUDIO / 'effects.json', 'audio-base-effects.json'),
        (AUDIO / 'activity-20261201/voices.json', 'audio-new-voices.json'),
    ):
        shutil.copyfile(src, candidate / target)
    (candidate / 'audio-files').symlink_to(AUDIO)
    edit(candidate, 'serve.py', [
        ("        if route in entry:",
         "        if route.startswith('/games/game628/audio/'):\n"
         "            audio = (HERE / 'audio-files').resolve()\n"
         "            file = (audio / route.removeprefix('/games/game628/audio/')).resolve()\n"
         "            return str(file if file.is_relative_to(audio) else HERE / '.missing')\n"
         "        if route in entry:"),
    ])
    edit(candidate, 'main.ts', [
        ("import './style.css';", "import './style.css';\nimport {CandidateAudio} from './candidate-audio.js';"),
        ("let sound:AudioContext|undefined;",
         "const audio = new CandidateAudio();\nwindow.game628CandidateAudio = audio;\n"
         "for (const gesture of ['pointerdown', 'keydown']) window.addEventListener(gesture, () => audio.unlock(), {capture:true});"),
        ("""async function chime(){
  try{
    sound??=new AudioContext();await sound.resume();
    const tone=sound.createOscillator(), gain=sound.createGain(), now=sound.currentTime;
    tone.type='sine';tone.frequency.setValueAtTime(523,now);
    gain.gain.setValueAtTime(volume/100*.13,now);gain.gain.linearRampToValueAtTime(0,now+.28);
    tone.connect(gain);gain.connect(sound.destination);tone.start(now);tone.stop(now+.3);
  }catch(error){console.warn('[628-ui] audio unavailable',error);}
}
""", ''),
        ("    volume=next;", "    volume=next;\n    audio.setVolume(next);"),
        ("sound:()=>void chime(),", "sound:()=>audio.play('ui.notification'),"),
        ("  input.enqueueAction(name,value);\n}});",
         "  audio.play(name==='title'||name==='cancel'?'ui.cancel':'ui.confirm',.72);\n  input.enqueueAction(name,value);\n}});"),
        ("  view=data.views[next]!;", "  view=data.views[next]!;\n  audio.setMenu(Boolean(view.overlay));\n"
         "  if (previous.screen==='street' && view.screen!=='street') audio.background();"),
        ("window.addEventListener('pagehide',()=>engine.stop());", "window.addEventListener('pagehide',()=>{engine.stop();audio.dispose();});"),
    ])
    edit(candidate, 'host.ts', [
        ("import {install, interactionUi, roomConfig, roomNames, entrancePose} from './world-interaction.js';",
         "import {install, interactionUi, roomConfig, roomNames, entrancePose} from './world-interaction.js';\n"
         "import {CandidateAudio} from './candidate-audio.js';"),
        ("async function main(){",
         "async function main(){\n const inheritedAudio = parent!==window ? parent.game628CandidateAudio : undefined;\n"
         " const audio = inheritedAudio ?? new CandidateAudio();\n"
         " for (const gesture of ['pointerdown', 'keydown']) window.addEventListener(gesture, () => audio.unlock(), {capture:true});"),
        ("   },interactionBlocked);", "   },interactionBlocked,audio);"),
        ("    interaction.update(v);",
         "    interaction.update(v);\n"
         "    const pose=engine.world.getComponent<Transform>('player','Transform');\n"
         "    const control=engine.world.getComponent<{type:'Controllable';speed:number}>('player','Controllable');\n"
         "    if(pose)audio.walk(v.page,v.environment?.current??'',pose,Boolean(v.sprint && (control?.speed??0) >= .04));"),
        ("   stage.dataset.interactionScene=name;",
         "   stage.dataset.interactionScene=name;\n"
         "   if(Object.hasOwn(roomNames,name))audio.play('shop.door-bell');\n"
         "   else if(Object.hasOwn(roomNames,previous.page))audio.play('door.close');"),
        ("()=>{stopped=true;observer.disconnect();",
         "()=>{stopped=true;if(!inheritedAudio)audio.dispose();observer.disconnect();"),
    ])
    edit(candidate, 'world-interaction.ts', [
        ("import {interactionCapability", "import type {CandidateAudio} from './candidate-audio.js';\nimport {interactionCapability"),
        ("blocked:()=>boolean) {", "blocked:()=>boolean, audio:CandidateAudio) {"),
        ("    modal.close();", "    modal.close();\n    audio.setReceipt(false);\n    audio.speak();\n    audio.play('ui.cancel',.65);"),
        ("      receipt=result.ok;", "      receipt=result.ok;\n"
         "      audio.play(result.ok?'shop.checkout':failureCue[result.reason]);"),
        ("  const economy = demoEconomy(stores);", "  const economy = demoEconomy(stores);\n"
         "  const failureCue = {invalid:'ui.disabled',stock:'shop.sold-out',funds:'shop.no-funds',capacity:'inventory.full'};"),
        ("      if(changed)receipt=false;\n      draw(selected);",
         "      if(changed) {\n"
         "        receipt=false;\n"
         "        const store=stores.find(item=>item.id===selected.store);\n"
         "        if(store && selected.product){\n"
         "          const quote=economy.availability(store,selected.product,1);\n"
         "          audio.play(!quote.ok?failureCue[quote.reason]:store.id==='milk-tea'?'tea.cup-set':'shop.tray');\n"
         "        } else audio.play('dialogue.open',.68);\n"
         "      }\n"
         "      if(selected.action==='talk' && cursor) audio.speak(`${selected.id}/${cursor}`);\n"
         "      audio.setReceipt(true);\n      draw(selected);"),
    ])
    vite = output / 'node_modules/.bin/vite'
    subprocess.run([output / 'node_modules/.bin/tsc', '--noEmit', '-p', candidate / 'tsconfig.json'], cwd=output, check=True)
    for mode in ('title', 'production'):
        subprocess.run([vite, 'build', '--config', candidate / 'vite.config.mjs', '--mode', mode], cwd=output, check=True)
    digest = hashlib.sha256()
    for file in sorted(candidate.rglob('*.js')):
        digest.update(file.read_bytes())
    for file in sorted((AUDIO / 'activity-20261201').glob('*.flac')):
        digest.update(file.read_bytes())
    data = {'baseline': expected, 'buildId': 'G628-activity-audio-' + digest.hexdigest()[:14]}
    (candidate / 'build-info.json').write_text(json.dumps(data) + '\n')
    print(candidate, data, flush=True)


if __name__ == '__main__':
    main()
