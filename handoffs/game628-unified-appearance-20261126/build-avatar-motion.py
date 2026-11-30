"""Extract the four venue animations missing from the shared editor rig."""
import json
import struct
from pathlib import Path

root = Path(__file__).resolve().parent
source = root / 'site/art/street-performers/traveler-martial-preview.glb'
data = source.read_bytes()
size, = struct.unpack_from('<I', data, 12)
model = json.loads(data[20:20 + size])
binary = data[28 + size:]
payload = bytearray()
views = []
accessors = []
lookup = {}

def accessor(index):
    if index in lookup:
        return lookup[index]
    value = dict(model['accessors'][index])
    view = dict(model['bufferViews'][value['bufferView']])
    assert view['buffer'] == 0 and 'sparse' not in value
    offset = view.get('byteOffset', 0)
    payload.extend(bytes(-len(payload) % 4))
    view['byteOffset'] = len(payload)
    payload.extend(binary[offset:offset + view['byteLength']])
    value['bufferView'] = len(views)
    views.append(view)
    lookup[index] = len(accessors)
    accessors.append(value)
    return lookup[index]

clips = []
for clip in model['animations']:
    if clip['name'] in {'idle', 'walk', 'wave'}:
        continue
    for channel in clip['channels']:
        target = channel['target']
        target['node'] = model['nodes'][target['node']]['name']
    for sampler in clip['samplers']:
        sampler['input'] = accessor(sampler['input'])
        sampler['output'] = accessor(sampler['output'])
    clips.append(clip)

url = '/appearance-preview/art/face-studio-20261120/street-motion.bin'
(root / ('site' + url)).write_bytes(payload)
(root / 'street-motion.json').write_text(json.dumps({
    'buffer': {'uri': url, 'byteLength': len(payload)},
    'bufferViews': views, 'accessors': accessors, 'animations': clips,
}, separators=(',', ':')) + '\n')
