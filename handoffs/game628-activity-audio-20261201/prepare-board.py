"""Build a separate street-boardclub audio candidate from current playable sources."""
import importlib.util
from pathlib import Path
import argparse
import shutil
import subprocess
import sys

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
    name = 'game628-street-boardclub-20261201'
    output.mkdir(parents=True)
    (output / 'handoffs').mkdir()
    for entry in ('src', 'scripts', 'node_modules', 'tsconfig.json', 'package.json', 'public', 'games'):
        (output / entry).symlink_to(shop.PROJECT / entry)
    candidate = output / 'handoffs' / name
    shutil.copytree(shop.PROJECT / 'handoffs' / name, candidate, symlinks=True,
                    ignore=shutil.ignore_patterns('dist', 'evidence'))
    for src, target in (
        (HERE / 'board-audio.ts', 'board-audio.ts'),
        (HERE / 'candidate-audio.ts', 'candidate-audio.ts'),
        (HERE / 'effects.json', 'audio-new-effects.json'),
        (shop.AUDIO / 'effects.json', 'audio-base-effects.json'),
        (shop.AUDIO / 'activity-20261201/voices.json', 'audio-new-voices.json'),
    ):
        shutil.copyfile(src, candidate / target)
    shop.edit(candidate, 'host.ts', [
        ("import { CLUB_THEME } from './theme.js';", """import { CLUB_THEME } from './theme.js';
import { CandidateAudio } from './candidate-audio.js';
const audio = new CandidateAudio();
for (const event of ['keydown', 'pointerdown']) window.addEventListener(event, () => audio.unlock(), {capture:true});
window.addEventListener('pagehide', () => audio.dispose());
"""),
        ("  const tree: LayoutNode", "  audio.background();\n  const tree: LayoutNode"),
        ("seed: 20261201, onExit:", "seed: 20261201, audio, onExit:"),
    ])
    shop.edit(candidate, 'session.ts', [
        ("export function mountBoardClub(container: HTMLElement, options: BoardClubMountOptions) {",
         "export function mountBoardClub(container: HTMLElement, options: BoardClubMountOptions & {audio?: CandidateAudio}) {"),
        ("  const core = createBoardClubCore(options);", "  const core = createBoardClubCore(options);\n"
         "  const sound = options.audio ? new BoardAudio(options.audio) : undefined;"),
        ("    ui.update(build(), CLUB_THEME);", "    sound?.present(core.read(), core.current?.roundKey() ?? '');\n    ui.update(build(), CLUB_THEME);"),
        ("    try { loop?.stop(); core.dispose(); ui?.(); }",
         "    try { options.audio?.background(); loop?.stop(); core.dispose(); ui?.(); }"),
    ])
    path = candidate / 'session.ts'
    path.write_text("import type { CandidateAudio } from './candidate-audio.js';\n"
                    "import { BoardAudio } from './board-audio.js';\n" + path.read_text())
    subprocess.run([output / 'node_modules/.bin/tsc', '--noEmit', '-p', candidate / 'tsconfig.json'], cwd=output, check=True)
    subprocess.run([output / 'node_modules/.bin/vite', 'build', '--config', candidate / 'vite.config.mjs'], cwd=output, check=True)
    shutil.copyfile(HERE / 'serve-activity.py', candidate / 'serve-activity.py')
    (candidate / 'audio-files').symlink_to(shop.AUDIO)
    print(candidate, flush=True)


if __name__ == '__main__':
    main()
