"""Overlay sound on the verified standalone estuary prototype."""
import argparse
import importlib.util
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
    output.mkdir(parents=True)
    (output / 'handoffs').mkdir()
    for entry in ('src', 'scripts', 'node_modules', 'tsconfig.json', 'package.json', 'games'):
        (output / entry).symlink_to(shop.PROJECT / entry)

    name = 'game628-fishing-polish-20261128'
    source = shop.PROJECT / 'handoffs' / name
    candidate = output / 'handoffs' / name
    candidate.mkdir()
    for file in ('host.ts', 'index.html', 'fishing-view.mjs', 'motion.json', 'landing.mjs', 'vite.config.mjs'):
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
        ("import { Engine }", "import { CandidateAudio } from './candidate-audio.js';\nimport { Engine }"),
        ("  const off = engine.subscribe", """  const audio = new CandidateAudio();
  const unlock = () => { audio.unlock(); audio.background('fishing-pond','pond'); };
  for (const event of ['keydown', 'pointerdown']) window.addEventListener(event, unlock, {capture:true});
  const sounds: Record<string,string> = {
    casting:'fishing.cast', waiting:'fishing.land', bite:'fishing.bite', hooked:'fishing.hook',
    pull:'fishing.reel-loose', strain:'fishing.reel-tight', catch:'fishing.catch', escape:'fishing.escape',
  };
  let lastPhase = '';
  const off = engine.subscribe"""),
        ("    Object.assign(engine.world.getComponent<AnimState3D>",
         "    if (phase !== lastPhase) { lastPhase = phase; if (sounds[phase]) audio.play(sounds[phase]); }\n"
         "    Object.assign(engine.world.getComponent<AnimState3D>"),
        ("() => { off(); engine.stop();", "() => { audio.dispose(); off(); engine.stop();"),
    ])
    subprocess.run([output / 'node_modules/.bin/vite', 'build', '--config', candidate / 'vite.config.mjs'], cwd=output, check=True)
    print(candidate, flush=True)


if __name__ == '__main__':
    main()
