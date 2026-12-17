"""Generate a fresh 21692 derivative, or import transform(site) to get a serial delta."""
import json,hashlib,sys,re,os,shutil,subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

HERE=Path(__file__).resolve().parent
BASE=HERE.parent/'game628-playflow-repair-20261213/dist/G628-PLAYFLOW-REVIEW-e67115189547f2cf'
ROOT='appearance-preview/art/face-studio-20261120'
BANK=ROOT+'/portrait-v1.bin'
def digest(b):return hashlib.sha256(b).hexdigest()
def encode(o):return (json.dumps(o,ensure_ascii=False,separators=(',',':'))+'\n').encode()
def geometry(src):
    import numpy as np
    import portrait_mesh as mesh
    blocks={};acc=[];views=[];buf=bytearray()
    def put(data):
        idx=len(acc);a=np.array(data,dtype='<u2' if data.ndim==1 else '<f4')
        if not np.isfinite(a).all():raise ValueError('Invalid values')
        buf.extend(b'\0'*(-len(buf)%4))
        views.append(dict(byteOffset=len(buf),byteLength=a.nbytes));buf.extend(a.tobytes())
        acc.append(dict(componentType=5123 if data.ndim==1 else 5126,type='SCALAR' if data.ndim==1 else 'VEC3',
                        count=len(a),min=np.atleast_1d(a.min(0)).tolist(),max=np.atleast_1d(a.max(0)).tolist()))
        return idx
    def part(key,pos,faces,norm,palette,mat):
        assert faces.max()<len(pos) and faces.min()>=0
        attrs=dict(POSITION=put(pos),NORMAL=put(norm))
        for i,c in enumerate(palette):
            assert c.min()>=0 and c.max()<=1
            attrs['COLOR_0' if not i else '_IRIS'+str(i)]=put(c)
        blocks[key]=dict(attributes=attrs,indices=put(faces.flatten()),material=mat)
    tri,c,shapes=mesh.head((src/ROOT/'head-cheek-jaw-v2.bin').read_bytes())
    pos,n=shapes[0];part('head',pos,tri,n,[c],3)
    blocks['head']['targets']=[dict(POSITION=put(p-pos),NORMAL=put(v-n)) for p,v in shapes[1:]]
    for kind in ['oval','almond','drop','half','wedge','square','diamond']:
        for side,sign in [('left',1),('right',-1)]:
            part('look-feature-eyes-'+kind+'-'+side,*mesh.eye(kind,sign),'eye')
    part('face-eyes-0',*mesh.paired_eye(2.67,4.18),'eye')
    part('face-eyes-2',*mesh.paired_eye(5.12,2.68),'eye')
    p,t,n,c=mesh.crown();part('hair-crown',p,t,n,[],7)
    p,t,n,c=mesh.brow();part('look-feature-brows-arc',p,t,n,[],7)
    p,t,n,c=mesh.hair();part('portrait-parting',p,t,n,[c],'gold')
    return blocks,acc,views,bytes(buf)

def dress(data,bake):
    blocks,acc,views,buf=bake
    a=json.loads(data)
    mi=len(a['materials'])
    for i in [6,7]:a['materials'].append(dict(a['materials'][i]))
    offset=len(a['accessors']);vi=len(a['bufferViews']);bi=len(a['buffers'])
    a['buffers'].append(dict(uri='/'+BANK,byteLength=len(buf)))
    a['bufferViews'].extend(dict(v,buffer=bi) for v in views)
    a['accessors'].extend(dict(v,bufferView=vi+i) for i,v in enumerate(acc))
    byname={n.get('name'):n for n in a['nodes']}
    for name,part in blocks.items():
        p=dict(part,material={'eye':mi,'gold':mi+1}.get(part['material'],part['material']),
               attributes={k:v+offset for k,v in part['attributes'].items()},indices=part['indices']+offset)
        if 'targets' in part:p['targets']=[{k:v+offset for k,v in t.items()} for t in part['targets']]
        if name=='portrait-parting':
            byname['Head']['children'].append(len(a['nodes']))
            a['nodes'].append(dict(name=name,mesh=len(a['meshes'])))
            a['meshes'].append(dict(name=name,primitives=[p]))
        elif name.endswith('-right'):
            byname[name]['mesh']=len(a['meshes'])
            a['meshes'].append(dict(name=name,primitives=[p]))
        else:
            idx=byname[name if name!='look-feature-brows-arc' else name+'-left']['mesh']
            m=a['meshes'][idx]
            if name=='head':assert len(m['weights'])==11
            elif name!='hair-crown':assert name.startswith(m['name'])
            m['primitives']=[p]
    return a
