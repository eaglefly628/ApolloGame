"""Soften rigid garments in their existing bone coordinates. Do not move sockets."""
import base64
import numpy as np
from portrait_assets import BANK

# Name suffix -> polynomial rounding factor, preserving the front and center.
RULES = {'shirt-body': .23, 'apron-front': .22, 'apron-pocket': .16, 'trouser-seat': .15, 'shoe': .17, 'sole': .09}

def round_garments(model, site):
    views, accessors = model['bufferViews'], model['accessors']
    buffer_index = len(model['buffers'])
    shared = {}
    payload = bytearray()
    def load(idx):
        a=accessors[idx]
        view=views[a['bufferView']]
        b=view['buffer']
        if b not in shared:
            uri=model['buffers'][b]['uri']
            shared[b]=base64.b64decode(uri.split(',')[1]) if uri.startswith('data:') else (site/uri.lstrip('/')).read_bytes()
        assert a['type']=='VEC3' and a['componentType']==5126 and view.get('byteStride',12)==12
        return np.frombuffer(shared[b],'<f4',a['count']*3,view.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3).astype(float)
    def write(array):
        a=np.asarray(array,dtype='<f4')
        vi=len(views)
        views.append(dict(buffer=buffer_index,byteOffset=len(payload),byteLength=a.nbytes,target=34962))
        payload.extend(a.tobytes())
        ii=len(accessors)
        accessors.append(dict(bufferView=vi,componentType=5126,count=len(a),type='VEC3',min=a.min(0).tolist(),max=a.max(0).tolist()))
        return ii
    for node in model['nodes']:
        name=node.get('name','')
        rule=RULES.get(name,RULES.get(name.split('-')[-1]))
        if not rule or 'mesh' not in node or 'skin' in node:continue
        prim,=model['meshes'][node['mesh']]['primitives']
        assert not prim.get('targets') and 'indices' not in prim
        attrs=prim['attributes'];p,n=load(attrs['POSITION']),load(attrs['NORMAL'])
        mid=(p.min(0)+p.max(0))*.5;half=np.maximum((p.max(0)-p.min(0))*.5,1e-4)
        q=(p-mid)/half
        # Move the corners inward. Planar seams stay aligned near their centers.
        m=q*(1-rule*(np.sum(q*q,axis=1,keepdims=True)-q*q)*.36)
        out=mid+m*half
        n=n*.55+q*.45
        n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),.00001)
        attrs.update(POSITION=write(out),NORMAL=write(n))
    model['buffers'].append(dict(uri='data:application/octet-stream;base64,'+base64.b64encode(payload).decode(),byteLength=len(payload)))
    return model
