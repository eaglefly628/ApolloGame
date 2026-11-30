"""Add the existing Title facial meshes to the unchanged street movement rig."""
import json
import struct
from pathlib import Path

ART = Path(__file__).resolve().parent / 'site/art'
STREET = ART / 'street-performers/traveler-martial-preview.glb'
FACE = ART / 'face-studio-20261120/face-0000.gltf'
OUTPUT = STREET.with_name('traveler-martial-title-faces.glb')
PARTS = {
    'eyes': ('eye--1', 'eye-1'),
    'brows': ('brow--1', 'brow-1'),
    'nose': ('nose',),
    'mouth': ('smile',),
}

def index_of(nodes, name):
    names = [index for index, node in enumerate(nodes) if node['name'] == name]
    (index,) = names
    return index

def main():
    original = STREET.read_bytes()
    json_length, = struct.unpack_from('<I', original, 12)
    street = json.loads(original[20:20 + json_length])
    payload = bytearray(original[28 + json_length:])
    face = json.loads(FACE.read_bytes())
    face_payload = (ART.parent / face['buffers'][0]['uri'].lstrip('/')).read_bytes()
    street_head = street['nodes'][index_of(street['nodes'], 'Head')]
    face_head = face['nodes'][index_of(face['nodes'], 'Head')]
    assert {k: v for k, v in street_head.items() if k != 'children'} == {
        k: v for k, v in face_head.items() if k != 'children'
    }, 'Title and traveler Head transforms differ'

    def copy_accessor(accessor_id):
        accessor = dict(face['accessors'][accessor_id])
        view = dict(face['bufferViews'][accessor['bufferView']])
        assert view['buffer'] == 0 and 'sparse' not in accessor
        start = view.get('byteOffset', 0)
        payload.extend(bytes(-len(payload) % 4))
        view['byteOffset'] = len(payload)
        payload.extend(face_payload[start:start + view['byteLength']])
        accessor['bufferView'] = len(street['bufferViews'])
        street['bufferViews'].append(view)
        street['accessors'].append(accessor)
        return len(street['accessors']) - 1

    variants = {}
    defaults = []
    for part, originals in PARTS.items():
        original_ids = [index_of(street['nodes'], name) for name in originals]
        defaults.extend(original_ids)
        original_mesh = street['nodes'][original_ids[0]]['mesh']
        material = street['meshes'][original_mesh]['primitives'][0]['material']
        variants[part] = []
        for option in range(3):
            name = f'face-{part}-{option}'
            source_node = face['nodes'][index_of(face['nodes'], name)]
            assert set(source_node) == {'name', 'mesh'}
            source_mesh = face['meshes'][source_node['mesh']]
            source_primitive, = source_mesh['primitives']
            assert set(source_primitive) == {'mode', 'attributes', 'material'}
            attributes = {key: copy_accessor(value) for key, value in source_primitive['attributes'].items()}
            mesh = {'name': name, 'primitives': [dict(source_primitive, attributes=attributes, material=material)]}
            variants[part].append(len(street['nodes']))
            street['nodes'].append(dict(source_node, mesh=len(street['meshes'])))
            street['meshes'].append(mesh)

    assert set(defaults).issubset(street_head['children'])
    street_head['extras'] = {'game628TitleFace': {'defaults': defaults, 'variants': variants}}
    street['buffers'][0]['byteLength'] = len(payload)
    data = json.dumps(street, separators=(',', ':')).encode()
    data += b' ' * (-len(data) % 4)
    payload.extend(bytes(-len(payload) % 4))
    OUTPUT.write_bytes(
        struct.pack('<4sII', b'glTF', 2, 28 + len(data) + len(payload))
        + struct.pack('<I4s', len(data), b'JSON') + data
        + struct.pack('<I4s', len(payload), b'BIN\0') + payload
    )

if __name__ == '__main__':
    main()
