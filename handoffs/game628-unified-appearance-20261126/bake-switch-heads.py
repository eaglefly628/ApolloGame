"""Append Game 628 head morphs to the frozen editor/street GLTF assets."""
from argparse import ArgumentParser
from copy import deepcopy
from hashlib import file_digest
from pathlib import Path
import base64
import json
import re

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ASSET_DIR = Path("site/appearance-preview/art/face-studio-20261120")
SCENE = Path("site/appearance-preview/scenes/avatar-studio.json")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data, indent=None):
    temp = path.with_name(path.name + '.new')
    temp.parent.mkdir(parents=True, exist_ok=True)
    temp.write_text(json.dumps(data, ensure_ascii=False, **({'indent': indent} if indent else {'separators': (',', ':')})) + '\n', encoding='utf-8', newline='\n')
    temp.replace(path)


def sample(y, profile):
    rows = np.array(profile['rows'])
    return tuple(np.interp(y, rows[:, 0], rows[:, column]) for column in range(1, 5))


def patch_model(source, dest, buffers, profiles):
    model = read(source)
    head = next(node for node in model['nodes'] if node['name'] == 'head')
    mesh = model['meshes'][head['mesh']]
    assert len(mesh['weights']) == 7

    def read_vec3(accessor_id):
        accessor = model['accessors'][accessor_id]
        view = model['bufferViews'][accessor['bufferView']]
        assert accessor['type'] == 'VEC3' and accessor['componentType'] == 5126
        return np.ndarray(
            (accessor['count'], 3), dtype='<f4', buffer=buffers[view['buffer']],
            offset=view.get('byteOffset', 0) + accessor.get('byteOffset', 0),
            strides=(view.get('byteStride', 12), 4),
        ).astype(np.float64)

    packed = bytearray()

    def append(values, bounded):
        assert np.isfinite(values).all()
        block = values.astype('<f4')
        view = len(model['bufferViews'])
        model['bufferViews'].append({'buffer': len(model['buffers']), 'byteOffset': len(packed),
                                     'byteLength': block.nbytes, 'target': 34962})
        packed.extend(block.tobytes())
        accessor = {'bufferView': view, 'componentType': 5126, 'count': len(block), 'type': 'VEC3'}
        if bounded:
            accessor.update(min=block.min(axis=0).tolist(), max=block.max(axis=0).tolist())
        model['accessors'].append(accessor)
        return len(model['accessors']) - 1

    for primitive in mesh['primitives']:
        assert len(primitive['targets']) == 7
        pos = read_vec3(primitive['attributes']['POSITION'])
        normal = read_vec3(primitive['attributes']['NORMAL'])
        x, y, z = (pos * head['scale'] + head['translation']).T
        nx, ny, nz = normal.T
        for profile in profiles:
            width, shift, depth, offset = sample(y, profile)
            above, below = sample(y + 1e-3, profile), sample(y - 1e-3, profile)
            dw, dy, dd, dz = (np.array(above) - np.array(below)) / 2e-3
            assert np.min(1 + dy) > 0
            transformed = np.array([nx / width,
                                    (ny - nx / width * x * dw - nz / depth * (z * dd + dz)) / (1 + dy),
                                    nz / depth]).T
            transformed /= np.linalg.norm(transformed, axis=1)[:, None]
            deltas = np.array([x * (width - 1), shift, z * (depth - 1) + offset]).T / head['scale']
            primitive['targets'].append({'POSITION': append(deltas, True), 'NORMAL': append(transformed - normal, False)})
    mesh['weights'].extend([0] * len(profiles))
    model['buffers'].append({'byteLength': len(packed), 'uri': 'data:application/octet-stream;base64,' +
                             base64.b64encode(packed).decode()})
    write(dest, model)


def option_ids(value, id, label):
    if isinstance(value, dict):
        return {k.replace('headShape.4', f'headShape.{id}'): option_ids(v, id, label) for k, v in value.items()}
    if isinstance(value, list):
        return [option_ids(v, id, label) for v in value]
    if isinstance(value, str):
        if value == '4':
            return str(id)
        return (value.replace('headShape.4', f'headShape.{id}').replace('headShape-4', f'headShape-{id}')
                .replace('倒三角', label))
    return value


def patch_scene(source, dest, profiles):
    data = read(source)
    entities = data['manifest']['entities']
    rules = data['uiConditions']

    def find(node, id):
        if node['id'] == id:
            return node
        for child in node.get('children', []):
            match = find(child, id)
            if match:
                return match

    root = find(data['layout'], 'head-catalog')
    existing = root['children'][-1]
    row = {**deepcopy(existing), 'id': 'row-head-shapes-extra', 'children': []}
    for profile in profiles:
        id, name = profile['id'], profile['name']
        for stem in ('input-looks.', 'select-looks.', 'preview-looks.', 'when-save.', 'effect-save.'):
            entities[f'{stem}headShape.{id}'] = option_ids(entities[f'{stem}headShape.4'], id, name)
        rules[f'looks.headShape.{id}'] = option_ids(rules['looks.headShape.4'], id, name)
        row['children'].append(option_ids(existing['children'][0], id, name))
    root['children'].append(row)
    write(dest, data)


def main():
    cli = ArgumentParser()
    cli.add_argument('frozen', type=Path, help='Frozen formal avatar directory')
    source = cli.parse_args().frozen.resolve()
    assert source != HERE
    profiles = read(HERE / 'head-profiles.json')
    assert [p['id'] for p in profiles] == list(range(8, 12))
    catalog = read(source / 'appearance-catalog.json')
    options = catalog['fields']['headShape']['options']
    assert len(options) == 8
    options.extend(p['name'] for p in profiles)
    write(HERE / 'appearance-catalog.json', catalog, indent=2)
    patch_scene(source / SCENE, HERE / SCENE, profiles)
    paths = sorted((source / ASSET_DIR).glob('avatar-*.gltf'))
    assert len(paths) == 36
    shared_buffers = {}
    for path in paths:
        model = read(path)
        buffers = []
        for buffer in model['buffers']:
            uri = buffer['uri']
            if uri.startswith('data:'):
                buffers.append(base64.b64decode(uri.split(',', 1)[1]))
            else:
                if uri not in shared_buffers:
                    shared_buffers[uri] = (source / 'site' / uri.lstrip('/')).read_bytes()
                buffers.append(shared_buffers[uri])
        patch_model(path, HERE / ASSET_DIR / path.name, buffers, profiles)
    manifest = read(source / 'runtime-inputs.json')
    updated = re.compile(r'/avatar-\d{4}\.gltf$')
    for record in manifest['files']:
        if not updated.search(record['path']):
            continue
        result = ROOT / record['path']
        with result.open('rb') as stream:
            record['sha256'] = file_digest(stream, 'sha256').hexdigest()
        record['bytes'] = result.stat().st_size
    manifest['candidate'] = 'G628-SWITCH-12-FACE'
    write(HERE / 'runtime-inputs.json', manifest, indent=2)
    print(f'Appended {len(profiles)} head morphs to {len(paths)} models')


if __name__ == '__main__':
    main()
