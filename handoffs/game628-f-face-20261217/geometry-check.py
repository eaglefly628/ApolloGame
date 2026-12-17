"""Check that the batched geometry is legal and keeps rig, motions and size presets."""
import json
from argparse import ArgumentParser
from pathlib import Path
import numpy as np
from build import BASE, HERE, POSE, read_json
from portrait_assets import BANK, geometry

receipt=read_json(HERE/'receipt.json')
cli=ArgumentParser(description=__doc__)
cli.add_argument('--source', type=Path, default=BASE)
cli.add_argument('--output', type=Path, default=HERE/'dist'/receipt['build'])
args=cli.parse_args()
BASE=args.source
output=args.output
bake,acc,views,bank=geometry(BASE)
assert (output/BANK).read_bytes()==bank

def buff(i):
    view=views[i]
    dtype='<u2' if acc[i]['type']=='SCALAR' else '<f4'
    return np.frombuffer(bank[view['byteOffset']:view['byteOffset']+view['byteLength']],dtype).reshape(-1,3)

for key,p in bake.items():
    xyz=buff(p['attributes']['POSITION'])
    faces=buff(p['indices'])
    assert faces.max()<len(xyz)
    assert np.min(np.linalg.norm(np.cross(xyz[faces[:,1]]-xyz[faces[:,0]],xyz[faces[:,2]]-xyz[faces[:,0]]),axis=1))>0,key
    assert np.allclose(np.linalg.norm(buff(p['attributes']['NORMAL']),axis=1),1,atol=.001),key
    if '_IRIS1' in p['attributes']:
        colors=[buff(p['attributes'][k]) for k in ['COLOR_0','_IRIS1','_IRIS2','_IRIS3']]
        assert len(set(c.tobytes() for c in colors))==4
        whites=colors[0][:,0]>.7
        assert all(np.array_equal(c[whites],colors[0][whites]) for c in colors)

head=bake['head']
head_base=buff(head['attributes']['POSITION'])
head_shapes=[head_base]+[head_base+buff(target['POSITION']) for target in head['targets']]
assert len(set(c.tobytes() for c in head_shapes))==12
bounds={}
counts=set()
for path in sorted((BASE/POSE).glob('avatar-????.gltf')):
    a=read_json(path)
    b=read_json(output/path.relative_to(BASE))
    assert all(a.get(k)==b.get(k) for k in ['skins','animations','scenes','scene'])
    for n,m in zip(a['nodes'],b['nodes']):
        if n['name']=='Head':
            assert m['children'][:-1]==n['children']
        else:
            assert all(n.get(k)==m.get(k) for k in ['name','children','translation','rotation','scale','skin'])
    assert b['buffers'][:-2]==a['buffers']
    names={n['name']:n for n in b['nodes']}
    for name in ['back-hair','side-hair--1','side-hair-1','hair-extra-0','hair-extra-1','Left-sleeve','Right-sleeve']:
        mesh=names[name]['mesh']
        assert a['meshes'][mesh]==b['meshes'][mesh],(path.name,name)
    torso=b['accessors'][b['meshes'][names['shirt-body']['mesh']]['primitives'][0]['attributes']['POSITION']]
    if path.stem in ['avatar-0010','avatar-0110','avatar-0210']:
        bounds[path.stem]=np.round(np.subtract(torso['max'],torso['min'])*np.array(names['shirt-body']['scale'])/116.27907,5).tolist()
    counts.add(path.stem)
assert len(counts)==36
assert bounds['avatar-0010'][0]<bounds['avatar-0110'][0]<bounds['avatar-0210'][0]
print(json.dumps({'build':receipt['build'],'geometryVariants':len(counts),'headVariants':len(head_shapes),
 'bodyDimensions':bounds,'irisPalettes':4,'sharedBankBytes':len(bank),'rigAndClipsUntouched':True,'pass':True},indent=2))
