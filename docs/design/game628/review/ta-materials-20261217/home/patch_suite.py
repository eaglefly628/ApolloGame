"""Patch Game 628 suite GLBs by authored material name, using local metre coordinates."""
import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

# sRGB base color, dielectric roughness, metalness, optional physical detail
PROFILES = {
    'bed': {
        'Honey pine': ('ab6e38', .64, 0, 'wood'),
        'Oiled trim': ('c68b49', .48, 0, 'wood'),
        'Oatmeal linen': ('dec9a5', .91, 0, 'cloth'),
        'Cotton': ('f2e4ca', .86, 0, 'cloth'),
        'Sage quilt': ('83926c', .88, 0, 'cloth'),
        'Woven stripe': ('b1b694', .89, 0, 'cloth'),
        'Butter piping': ('ddae60', .78, 0, 'cloth'),
        'Brass': ('d7a35a', .44, .62, None),
    },
    'bath': {
        'Warm porcelain': ('f3e8d3', 1, 0, 'glaze'),
        'Ivory': ('e6d5b8', .72, 0, None),
        'Celadon': ('a5b69d', .57, 0, None),
        'Plaster': ('edcba8', .88, 0, None),
        'Oak': ('9d6034', .64, 0, 'wood'),
        'Brass': ('d8a254', .42, .65, None),
        'Bay': ('4a6948', .72, 0, None),
        'Frost': ('f1d89d', .65, 0, None),
        'Silver glass': ('b7c5ba', .32, .40, None),
        'Reed': ('bf925d', .90, 0, 'reed'),
        'Flax': ('e0c8a1', .89, 0, 'cloth'),
        'Lampshade': ('f3dcae', .72, 0, None),
        'Sisal': ('b89968', .91, 0, 'reed'),
    },
}


def srgb_color(text):
    return [round((c/255/12.92 if c/255<=.04045 else ((c/255+.055)/1.055)**2.4),6)
            for c in bytes.fromhex(text)] + [1]


class Model:
    def __init__(self, raw):
        version, total, length, kind = struct.unpack_from('<III4s',raw,4)
        assert raw[:4]==b'glTF' and (version,total,kind)==(2,len(raw),b'JSON')
        self.doc = json.loads(raw[20:20+length])
        binary_size, binary_type = struct.unpack_from('<I4s',raw,20+length)
        assert binary_type==b'BIN\0' and binary_size==len(raw)-length-28
        self.binary=bytearray(raw[length+28:])
        assert len(self.doc['buffers'])==1

    def values(self, index):
        a=self.doc['accessors'][index]
        assert 'sparse' not in a
        v=self.doc['bufferViews'][a['bufferView']]
        dt=np.dtype({5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']])
        n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        start=v.get('byteOffset',0)+a.get('byteOffset',0)
        return np.ndarray((a['count'],n),dt,self.binary,start,(v.get('byteStride',n*dt.itemsize),dt.itemsize)).copy()

    def view(self,data,target=None):
        self.binary.extend(bytes(-len(self.binary)%4))
        v=dict(buffer=0,byteOffset=len(self.binary),byteLength=len(data))
        if target:
            v['target']=target
        self.doc['bufferViews'].append(v)
        self.binary.extend(data)
        return len(self.doc['bufferViews'])-1

    def attribute(self,values):
        array=np.asarray(values,dtype='<f4')
        self.doc['accessors'].append(dict(bufferView=self.view(array.tobytes(),34962),
            componentType=5126,count=len(array),type='VEC'+str(array.shape[1])))
        return len(self.doc['accessors'])-1

    def texture(self, name, rgb, clamp=False):
        out=BytesIO()
        Image.fromarray(rgb).save(out,format='PNG',optimize=True)
        images=self.doc.setdefault('images',[])
        samplers=self.doc.setdefault('samplers',[])
        textures=self.doc.setdefault('textures',[])
        images.append(dict(name=name,mimeType='image/png',bufferView=self.view(out.getvalue())))
        sampler=dict(magFilter=9729,minFilter=9987,wrapS=33071 if clamp else 10497,wrapT=33071 if clamp else 10497)
        if sampler not in samplers: samplers.append(sampler)
        textures.append(dict(source=len(images)-1,sampler=samplers.index(sampler)))
        return len(textures)-1

    def finish(self):
        self.binary.extend(bytes(-len(self.binary)%4))
        self.doc['buffers'][0]['byteLength']=len(self.binary)
        desc=json.dumps(self.doc,ensure_ascii=False,separators=(',',':')).encode()
        desc+=b' '*(-len(desc)%4)
        size=28+len(desc)+len(self.binary)
        return struct.pack('<4sIII4s',b'glTF',2,size,len(desc),b'JSON')+desc+struct.pack('<I4s',len(self.binary),b'BIN\0')+self.binary


def patterns(kind):
    y,x=np.mgrid[0:256,0:256]/256
    rng=np.random.default_rng(628)
    if kind in ('cloth','reed'):
        coarse=kind=='reed'
        nx,ny=(17,24) if coarse else (29,31)
        warp=np.cos(2*np.pi*(nx*x+.045*np.sin(2*np.pi*5*y)))
        weft=np.cos(2*np.pi*(ny*y+.054*np.sin(2*np.pi*4*x)))
        cloth=(1+(.060 if coarse else .035)*(warp+weft)+.025*warp*weft)
        signal=cloth+.022*np.cos(2*np.pi*(3*x+2*y))+rng.normal(0,.010,x.shape)
        return np.repeat(np.clip(235*signal,0,255).astype('uint8')[...,None],3,axis=-1)
    v=y+.017*np.sin(2*np.pi*x)+.007*np.sin(2*np.pi*(2*x+y))
    signal=.043*np.sin(2*np.pi*14*v)+.027*np.sin(2*np.pi*(29*v+2*x))
    signal+=.05*np.sin(2*np.pi*(3*v+x))+.022*np.sin(2*np.pi*(11*v+3*x))
    tone=np.clip(236*(1+signal)+rng.normal(0,1.3,x.shape),0,255).astype('uint8')
    return np.stack((tone,tone,np.minimum(tone.astype(int)+2,255)),axis=-1).astype('uint8')


def coordinates(kind, p, n):
    x,y,z=p.T
    if kind=='glaze':
        # The source shares one porcelain slot between bath fittings and floor tiles.
        floor=(y<.014)&(np.abs(n[:,1])>.60)
        return np.column_stack((np.where(floor,.75,.25), np.full(len(p),.5)))
    if kind=='wood':
        return np.column_stack(((x+.53*z+.48*y)*.92,(z+.51*y-.23*x)*1.33))
    scale=3.8 if kind=='cloth' else 2.8
    return np.column_stack(((x+.29*y)*scale,(z+.72*y)*scale))


def shade(profile,name,p,n,other_positions):
    x,y,z=p.T
    amount=np.zeros(len(p))
    if profile=='bed':
        amount=.13*np.exp(-np.maximum(y,0)/.085)
        seam=np.exp(-((y-.437)/.045)**2)*np.maximum(0,1-n[:,1])
        if name in ('Oatmeal linen','Cotton','Sage quilt'):
            amount+=.072*seam
        if name in ('Honey pine','Oiled trim'):
            amount+=.072*np.exp(-((y-.28)/.11)**2)
    else:
        corner=np.exp(-np.maximum(np.minimum(x,z),0)/.067)
        amount=.075*corner
        if name not in ('Plaster','Frost','Silver glass','Bay'):
            amount+=.055*np.exp(-np.maximum(y,0)/.095)
        if name=='Warm porcelain':
            amount+=.060*np.exp(-np.maximum(y,0)/.082)
    if other_positions is not None and len(other_positions):
        gap=cKDTree(other_positions).query(p,k=1)[0]
        close=np.exp(-gap/(.025 if profile=='bed' else .036))
        eligible=(y>.027) if profile=='bath' else (y<.552)
        amount+=.105*close*eligible
    if name in ('Honey pine','Oiled trim','Oak'):
        cut=(np.abs(n[:,0])>.88)&(np.abs(n[:,1])<.35)
        amount+=.048*cut
        # Low-amplitude rings on selected cut faces, under the grain detail.
        rings=np.cos(140*np.hypot((y-.29)*.78,z-.015))
        amount+=.035*(rings+.9)*cut
    result=(1-np.clip(amount,0,.28))
    return np.repeat(result[:,None],3,axis=1)


def patch(raw,profile):
    model=Model(raw)
    doc=model.doc
    rules=PROFILES[profile]
    by_material={i:rules[m['name']] for i,m in enumerate(doc['materials']) if m.get('name') in rules}
    assert by_material, 'No recognized authored material names'
    required={'Honey pine','Oatmeal linen','Sage quilt'} if profile=='bed' else {'Warm porcelain','Celadon','Oak'}
    actual={doc['materials'][i]['name'] for i in by_material}
    assert required <= actual, f'Missing target material(s): {required-actual}'
    details={}
    for kind in sorted({v[3] for v in by_material.values() if v[3]}):
        if kind in ('cloth','wood','reed'):
            details[kind]=model.texture('TA '+kind+' detail',patterns(kind))
        if kind=='glaze':
            image=np.full((16,16,3),0,dtype='uint8')
            image[...,:8,1]=79
            image[...,8:,1]=167
            details[kind]=model.texture('TA porcelain glaze and satin tile',image,True)
    # Group closest contact samples within the same mesh coordinate system.
    for mesh in doc['meshes']:
        parts=[]
        for prim in mesh['primitives']:
            slot=prim.get('material')
            if slot not in by_material:
                continue
            a=prim['attributes']
            p=model.values(a['POSITION'])
            name=doc['materials'][slot]['name']
            parts.append((slot,prim,p,name))
        for slot,prim,p,name in parts:
            a=prim['attributes']
            n=model.values(a['NORMAL'])
            textures=by_material[slot][3]
            near=[other for other_slot,_,other,other_name in parts
                  if other_slot!=slot and other_name not in ('Woven stripe','Plaster','Frost','Silver glass','Celadon','Bay')
                  and len(other)]
            other=np.concatenate(near) if near else None
            if profile=='bath' and other is not None:
                other=other[other[:,1]>.024]
            colors=shade(profile,name,p,n,other)
            if 'COLOR_0' in a:
                old=model.values(a['COLOR_0'])
                if old.dtype.kind in 'ui':
                    old=old.astype(float)/np.iinfo(old.dtype).max
                rgb=old[:,:3]*colors
                colors=np.column_stack((rgb,old[:,3])) if old.shape[1]==4 else rgb
            a['COLOR_0']=model.attribute(colors)
            if textures:
                assert 'TEXCOORD_3' not in a, 'Reserved TA UV channel is in use'
                a['TEXCOORD_3']=model.attribute(coordinates(textures,p,n))
    for slot,(color,rough,metal,kind) in by_material.items():
        mat=doc['materials'][slot]
        pbr=mat.setdefault('pbrMetallicRoughness',{})
        pbr.update(baseColorFactor=srgb_color(color),roughnessFactor=rough,metallicFactor=metal)
        if kind=='glaze':
            pbr['metallicRoughnessTexture']={'index':details[kind],'texCoord':3}
        elif kind:
            pbr['baseColorTexture']={'index':details[kind],'texCoord':3}
    return model.finish(),sorted(actual)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('profile',choices=PROFILES)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    if args.source.resolve()==args.output.resolve() or args.output.exists():
        parser.error('Choose a new output path separate from the source.')
    raw=args.source.read_bytes()
    data,names=patch(raw,args.profile)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_bytes(data)
    print(json.dumps(dict(profile=args.profile,inputSHA256=sha256(raw).hexdigest(),
        sha256=sha256(data).hexdigest(),bytes=len(data),materials=names,output=str(args.output)),ensure_ascii=False))

if __name__=='__main__':
    main()
