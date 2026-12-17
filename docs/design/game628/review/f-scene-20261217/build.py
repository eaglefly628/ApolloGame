"""Export the tracked Game628 scene increment without modifying a playable build."""
import argparse
import json
from pathlib import Path
import re
import tempfile
from camera import transform as transform_camera
from hud import style_hud
from scene_assets import encoded, make_assets, read, sha

HERE = Path(__file__).resolve().parent
LOCK = HERE / 'scene-lock.json'


def generate(parent, output, include_camera, ui_tokens):
    if output.exists() or output.is_relative_to(parent):
        raise ValueError('Choose a new output directory outside the parent')
    lock = read(LOCK)
    meta = read(parent / 'build-info.json')
    for relative, expected in lock['inputs'].items():
        if sha((parent / relative).read_bytes()) != expected:
            raise ValueError(f'Scene input changed: {relative}')
    assets, metrics = make_assets(parent)
    hashes = {path: sha(raw) for path, raw in assets.items()}
    if hashes != lock['sceneOutputs']:
        bad = sorted(path for path in hashes.keys() | lock['sceneOutputs'].keys()
                     if hashes.get(path) != lock['sceneOutputs'].get(path))
        raise ValueError('Historical scene output bytes differ: ' + ', '.join(bad))
    if include_camera:
        [active] = re.findall(r'src="/(assets/town-[\w-]+\.js)"', (parent / 'play.html').read_text())
        assets[active] = transform_camera((parent / active).read_text(), read(HERE / 'camera.json')).encode()
    if ui_tokens:
        assets.update(style_hud(parent, ui_tokens))
    records = {relative: {'before': sha((parent / relative).read_bytes()) if (parent / relative).exists() else None,
                          'after': sha(raw), 'bytes': len(raw)} for relative, raw in assets.items()}
    output.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        stage = Path(temporary) / 'overlay'
        stage.mkdir()
        for relative, raw in assets.items():
            path = stage / relative
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(raw)
        receipt = {'parent': meta['buildId'], 'historicalReference': lock['historicalReference'],
                   'includeCamera': include_camera, 'files': records, **metrics}
        (stage / 'scene-receipt.json').write_bytes(encoded(receipt))
        stage.rename(output)
    print(f'{len(records)} scene paths ready in {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('parent', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--camera', action='store_true', help='Apply only to pre-camera hosts')
    parser.add_argument('--ui-tokens', type=Path, help='Read the TA seat’s f-ui.mjs')
    options = parser.parse_args()
    generate(options.parent.resolve(), options.output.resolve(), options.camera, options.ui_tokens)
