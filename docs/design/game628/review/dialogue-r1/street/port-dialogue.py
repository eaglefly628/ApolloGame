"""Apply the dialogue-only delta to a compatible frozen Game 628 host in a new directory."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory

from build import HERE, fingerprint, inventory, patch_dialogue_host, replace_once

SCRIPT = re.compile(r'<script\b[^>]*\bsrc="/(?P<host>assets/town-[\w-]+\.js)"[^>]*></script>')
STYLESHEET = '<link rel="stylesheet" href="/street-dialogue.css">'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--parent', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    parent, output = args.parent.resolve(), args.output.resolve()
    if output.exists() or parent in output.parents:
        parser.error('Choose a new output path outside the frozen parent')
    html = (parent / 'play.html').read_text()
    matches = list(SCRIPT.finditer(html))
    if len(matches) != 1 or STYLESHEET in html:
        parser.error('Expected one existing town module and an unpatched dialogue stylesheet')
    old_host = matches[0]['host']
    original = (parent / old_host).read_text()
    patched = patch_dialogue_host(original)
    new_host = 'assets/town-dialogue-' + sha256(patched.encode()).hexdigest()[:12] + '.js'
    receipt = json.loads((parent / 'build-info.json').read_text())
    original_files = inventory(parent)
    if receipt['fingerprint'] != fingerprint(original_files):
        parser.error('Parent content does not match its build receipt')

    with TemporaryDirectory(dir=output.parent) as temporary:
        site = Path(temporary) / 'site'
        shutil.copytree(parent, site)
        (site / new_host).write_text(patched)
        shutil.copyfile(HERE / 'street-dialogue.css', site / 'street-dialogue.css')
        html = replace_once(html, '/' + old_host, '/' + new_host)
        (site / 'play.html').write_text(replace_once(html, '</head>', STYLESHEET + '\n</head>'))
        files = inventory(site)
        changed = {p for p, value in original_files.items() if files.get(p) != value}
        added = files.keys() - original_files.keys()
        if changed != {'play.html'} or added != {new_host, 'street-dialogue.css'}:
            raise ValueError(f'Unexpected output delta. Changed {changed}, added {added}')
        digest = fingerprint(files)
        receipt.update(buildId='G628-STREET-DIALOGUE-' + digest[:16], fingerprint=digest,
                       streetDialogueBaseline=receipt['buildId'], streetDialogueHost=new_host)
        (site / 'build-info.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
        site.rename(output)
    print(receipt['buildId'], output)


if __name__ == '__main__':
    main()
