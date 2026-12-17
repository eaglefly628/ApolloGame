import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import shutil
import struct
import subprocess

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

PARENT = '5b24bee286a6b1077ba228238baae90d0fad9c3eb5e27d1db27dea44dd5c9394'
SOURCES = {
    'baked-refined-k-home-low-wood-cabinet': ('cabinet-night', '3d821acc8267dbb34ce3f909d1cb6a3880218aeb91c584834b90789b3e14f81d'),
    'home-sun-clock-cabinet': ('cabinet-day', '94cf33891865cd7e5bf897132768779d5b4f444f963280a58ea3c5dca878ff20'),
    'home-v5-daylight-oak-table': ('table-night', 'cb2bf5b175e6e5542f89dd270e755306a24e67a2e552e6fd2f5a629151309500'),
    'home-sun-clock-table': ('table-day', '4d88c47ad454a47f9d3b6fb2a667882321e362d2c38dd9a7adaf95f5ac7f3908'),
}
SIZE = 1024
PAD = 6
sha = lambda data: sha256(data).hexdigest()
encode = lambda data: (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode()


class GLB:
    def __init__(self, raw):
        assert raw[:4] == b'glTF'
        length = struct.unpack_from('<I', raw, 12)[0]
        self.doc = json.loads(raw[20:20+length])
        self.bin = bytearray(raw[length+28:])
        self.source = bytes(self.bin)

    def array(self, index):
        accessor = self.doc['accessors'][index]
        view = self.doc['bufferViews'][accessor['bufferView']]
        dtype = np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[accessor['componentType']])
        width = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[accessor['type']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        stride = view.get('byteStride', width*dtype.itemsize)
        return np.ndarray((accessor['count'],width), dtype, self.bin, offset, (stride,dtype.itemsize)).copy()

    def view(self, data, target=None):
        self.bin.extend(bytes(-len(self.bin) % 4))
        view = dict(buffer=0,byteOffset=len(self.bin),byteLength=len(data))
        if target:
            view['target'] = target
        self.bin.extend(data)
        self.doc['bufferViews'].append(view)
        return len(self.doc['bufferViews'])-1

    def accessor(self, array, spec, index=False):
        row = {k:v for k,v in spec.items() if k in ('componentType','type','normalized','min','max')}
        row.update(count=len(array),bufferView=self.view(array.tobytes(),34963 if index else 34962))
        self.doc['accessors'].append(row)
        return len(self.doc['accessors'])-1

    def texture(self, pixels, label, color):
        buf = BytesIO()
        Image.fromarray(pixels).save(buf, format='JPEG' if color else 'PNG', **({'quality':91,'subsampling':0} if color else {'optimize':True}))
        index = len(self.doc['images'])
        self.doc['images'].append(dict(name=label,mimeType='image/jpeg' if color else 'image/png',bufferView=self.view(buf.getvalue())))
        self.doc['textures'].append(dict(source=index,sampler=self.sampler))
        return len(self.doc['textures'])-1

    def finish(self):
        assert self.bin.startswith(self.source)
        self.bin.extend(bytes(-len(self.bin) % 4))
        self.doc['buffers'][0]['byteLength'] = len(self.bin)
        doc = json.dumps(self.doc,separators=(',',':')).encode()
        doc += b' ' * (-len(doc) % 4)
        return (struct.pack('<4sIII4s',b'glTF',2,28+len(doc)+len(self.bin),len(doc),b'JSON') + doc
                + struct.pack('<I4s',len(self.bin),b'BIN\0') + self.bin)


def weld_parts(points, triangles):
    _, weld = np.unique(np.round(points,5), axis=0, return_inverse=True)
    leaders = list(range(int(weld.max())+1))
    def root(n):
        while leaders[n] != n:
            leaders[n] = leaders[leaders[n]]
            n = leaders[n]
        return n
    for a,b,c in weld[triangles]:
        roots = {root(a), root(b), root(c)}
        for leader in roots:
            leaders[leader] = min(roots)
    ids = np.array([root(n) for n in weld])
    return ids


def charts_for_model(model):
    charts, jobs = [], []
    for mesh_index, mesh in enumerate(model.doc['meshes']):
        groups = {}
        for primitive in mesh['primitives']:
            mat = model.doc['materials'][primitive['material']]
            if 'hardware' not in mat['name']:
                groups.setdefault(primitive['attributes']['POSITION'],[]).append(primitive)
        for pos, primitives in groups.items():
            points = model.array(pos)
            batches = [model.array(p['indices']).reshape(-1,3) for p in primitives]
            full = np.concatenate(batches)
            ids = weld_parts(points,full)
            bounds = {i:(points[ids==i].min(0),points[ids==i].max(0)) for i in np.unique(ids)}
            directions = np.cross(points[full[:,1]]-points[full[:,0]],points[full[:,2]]-points[full[:,0]])
            axes = np.abs(directions).argmax(axis=1)
            signs = directions[np.arange(len(full)),axes] >= 0
            groups_for_faces = [(int(ids[tri[0]]),int(axis),bool(sign)) for tri,axis,sign in zip(full,axes,signs)]
            chart_ids = np.empty(len(full),dtype=int)
            for group in sorted(set(groups_for_faces)):
                selected = np.array([a==group for a in groups_for_faces])
                vertices = points[np.unique(full[selected])]
                part, axis, sign = group
                lo,hi = bounds[part]
                grain = 0 if mesh.get('name')=='Cube.011' else int(np.argmax(hi-lo))
                if 'cabinet' in model.label and hi[0]-lo[0] > .23:
                    grain = 0
                other = [a for a in range(3) if a!=axis]
                if grain in other:
                    other = [grain]+[a for a in other if a!=grain]
                lower,upper=vertices[:,other].min(0),vertices[:,other].max(0)
                fixed = float(np.quantile(vertices[:,axis],.9 if sign else .1))
                chart_ids[selected] = len(charts)
                charts.append(dict(lower=lower,upper=upper,axes=other,plane=axis,fixed=fixed,endgrain=axis==grain,
                    bounds=bounds,part=part,grain=grain,mesh=mesh_index))
            offset = 0
            for primitive,faces in zip(primitives,batches):
                jobs.append((primitive,points,faces,chart_ids[offset:offset+len(faces)]))
                offset += len(faces)
    return charts,jobs


def pack(charts):
    for density in (580,500,420,350,290,230,175):
        sizes = [np.maximum(3,np.ceil((c['upper']-c['lower'])*density).astype(int))+2*PAD for c in charts]
        x=y=row=0
        for i in sorted(range(len(charts)),key=lambda k:sizes[k][1],reverse=True):
            width,height=sizes[i]
            if x+width>SIZE:
                x=0
                y+=row
                row=0
            if y+height>SIZE:
                break
            charts[i]['box']=(int(x),int(y),int(width),int(height))
            x+=width
            row=max(row,height)
        else:
            return int(density)
    raise ValueError('Wood atlas exceeds budget')


def art(chart, label):
    x,y,width,height=chart['box']
    lower,upper=chart['lower'],chart['upper']
    s,t=np.meshgrid(np.clip((np.arange(width)-PAD+.5)/(width-2*PAD),0,1),
                    np.clip((np.arange(height)-PAD+.5)/(height-2*PAD),0,1))
    u,v=lower[:,None,None]+(upper-lower)[:,None,None]*np.array([s,t])
    seed = int.from_bytes(sha256(str((label,chart['mesh'],chart['part'],chart['grain'])).encode()).digest()[:4],'little')
    rng=np.random.default_rng(seed)
    field=rng.random((80,120))
    def noise(a,b):
        return map_coordinates(field,[a%80,b%120],order=1,mode='wrap')-.5
    if chart['endgrain']:
        center=lower-(upper-lower)*np.array([.36,.18])
        radius=np.hypot(u-center[0],(v-center[1])*1.4)
        fibers=np.sin((radius*102+1.8*noise(u*15,v*17))*6.283)*2.2
        grain=2.7*noise(u*43,v*71)+fibers+2.0*noise(u*131,v*173)
    else:
        bend=.016*noise(u*5.5,v*8.1)+.004*noise(u*14,v*5)
        if chart['mesh']==1 or label=='cabinet':
            knot_u=lower[0]+(upper[0]-lower[0])*.72
            knot_v=lower[1]+(upper[1]-lower[1])*.3
            bend+=.010*np.exp(-((u-knot_u)/.13)**2-((v-knot_v)/.037)**2)
        fiber=v+bend
        grain=15*noise(u*2.6,fiber*91)+7*noise(u*11,fiber*230)+4*noise(u*24,fiber*463)
        grain+=3*np.sin((fiber*52+noise(u*7,v*18))*6.283)
    coords=np.empty((*u.shape,3))
    coords[...,chart['axes'][0]]=u
    coords[...,chart['axes'][1]]=v
    coords[...,chart['plane']]=chart['fixed']
    clearance=np.full(u.shape,.10)
    for part,(lo,hi) in chart['bounds'].items():
        if part==chart['part'] or np.min(hi-lo)<.001:
            continue
        offset=np.maximum(np.maximum(lo-coords,coords-hi),0)
        clearance=np.minimum(clearance,np.linalg.norm(offset,axis=-1))
    contact=np.exp(-clearance/.012)
    palette=np.array([171.,113.,56.] if label=='cabinet' else ([185.,126.,66.] if chart['mesh']==1 else [172.,113.,58.]))
    broad=11*noise(u*3,v*13)
    tone=grain+broad+rng.normal(0,.62,u.shape)+rng.uniform(-4,4)-5*contact
    rgb=np.clip(palette+tone[...,None]*np.array([1,.87,.57])-(4 if chart['endgrain'] else 0),0,255).astype('uint8')
    polish=.57 if chart['mesh']==1 and not chart['endgrain'] else (.71 if chart['endgrain'] else .65)
    orm=np.stack(((1-.25*contact)*255,np.clip(polish+grain*.004+.02*contact,.51,.79)*255,np.zeros_like(u)),axis=-1).astype('uint8')
    return rgb,orm


def transform(raw,label):
    model=GLB(raw)
    model.label=label
    model.sampler=len(model.doc['samplers'])
    model.doc['samplers'].append(dict(wrapS=33071,wrapT=33071,minFilter=9987,magFilter=9729))
    charts,jobs=charts_for_model(model)
    density=pack(charts)
    color=np.full((SIZE,SIZE,3),(166,111,55),dtype='uint8')
    orm=np.full((SIZE,SIZE,3),(255,172,0),dtype='uint8')
    for chart in charts:
        x,y,w,h=chart['box']
        color[y:y+h,x:x+w],orm[y:y+h,x:x+w]=art(chart,label)
    maps=[model.texture(color,'TA honey oak · cut grain',True),model.texture(orm,'TA wood · joints and finish',False)]
    for primitive,points,faces,chart_ids in jobs:
        attrs=primitive['attributes']
        assert 'TEXCOORD_3' not in attrs
        pairs,index=np.unique(np.column_stack((faces.ravel(),np.repeat(chart_ids,3))),axis=0,return_inverse=True)
        subset=pairs[:,0]
        uvs=np.empty((len(pairs),2),dtype='<f4')
        for chart_id in np.unique(pairs[:,1]):
            chart=charts[chart_id]
            sel=pairs[:,1]==chart_id
            x,y,w,h=chart['box']
            values=points[subset[sel]][:,chart['axes']]
            fraction=(values-chart['lower'])/np.maximum(1e-6,chart['upper']-chart['lower'])
            uvs[sel]=(np.array([x+PAD,y+PAD])+fraction*np.array([w-2*PAD,h-2*PAD]))/SIZE
        for name,accessor in list(attrs.items()):
            attrs[name]=model.accessor(model.array(accessor)[subset],model.doc['accessors'][accessor])
        attrs['TEXCOORD_3']=model.accessor(uvs,dict(componentType=5126,type='VEC2'))
        old_spec=model.doc['accessors'][primitive['indices']]
        primitive['indices']=model.accessor(index.astype('<u4').reshape(-1,1),
            dict(componentType=5125,type='SCALAR',min=[0],max=[len(pairs)-1]),True)
        assert old_spec['count']==len(index)
    for mat in model.doc['materials']:
        pbr=mat['pbrMetallicRoughness']
        if 'hardware' in mat['name']:
            pbr.update(baseColorFactor=[.48,.29,.091,1],metallicFactor=.66,roughnessFactor=.43)
            continue
        pbr.update(baseColorTexture=dict(index=maps[0],texCoord=3),
            metallicRoughnessTexture=dict(index=maps[1],texCoord=3),roughnessFactor=1,metallicFactor=0)
        mat['occlusionTexture']=dict(index=maps[1],texCoord=3,strength=.86)
    return model.finish(),dict(charts=len(charts),texelsPerMeter=density)


def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('parent',type=Path)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    parent=args.parent.resolve()
    out=args.output.resolve()
    assert not out.exists() and not out.is_relative_to(parent)
    meta=json.loads((parent/'build-info.json').read_text())
    assert meta['fingerprint']==PARENT
    index=json.loads((parent/'stream-index.json').read_text())
    receipt=dict(parent=dict(id=meta['buildId'],fingerprint=PARENT),assets={})
    overlay=Path(__file__).resolve().parent/'overlay'
    for key,(label,expected) in SOURCES.items():
        before=index['assets'][key]
        oldpath=before['src'].lstrip('/')
        original=(parent/oldpath).read_bytes()
        assert sha(original)==expected,key
        variant,stats=transform(original,label.split('-')[0])
        path='art/ta-home-honey-oak/'+label+'.glb'
        after={**before,'src':'/'+path,'bytes':len(variant)}
        dest=overlay/path
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(variant)
        receipt['assets'][key]=dict(before=before,after=after,parentSHA256=expected,sha256=sha(variant),**stats)
        index['assets'][key]=after
    fp=sha(encode(receipt))
    receipt['candidate']=dict(id='G628-HOME-HONEY-OAK-'+fp[:16],fingerprint=fp)
    if shutil.which('ditto'):
        subprocess.run(['cp','-cR',str(parent),str(out)],check=True)
    else:
        shutil.copytree(parent,out)
    shutil.copytree(overlay,out,dirs_exist_ok=True)
    (out/'stream-index.json').write_bytes(encode(index))
    (out/'build-info.json').write_bytes(encode({**meta,'buildId':receipt['candidate']['id'],'fingerprint':fp,'homeHoneyOakTA':receipt}))
    (overlay.parent/'receipt.json').write_bytes(encode(receipt))
    print(receipt['candidate'])

if __name__=='__main__':
    main()
