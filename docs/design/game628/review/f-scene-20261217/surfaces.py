"""Batch F surface treatment on the actual asset meshes and existing surface maps."""
import io,json,struct
import numpy as np
from PIL import Image,ImageFilter

def glb_read(raw):
    size=struct.unpack_from('<I',raw,12)[0]
    return json.loads(raw[20:20+size]),bytearray(raw[28+size:])

def glb_write(doc,blob):
    doc['buffers'][0]['byteLength']=len(blob)
    data=json.dumps(doc,ensure_ascii=False,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    return struct.pack('<4sIII4s',b'glTF',2,len(data)+len(blob)+28,len(data),b'JSON')+data+struct.pack('<I4s',len(blob),b'BIN\0')+blob

def add_view(doc,blob,data,target=None):
    blob.extend(b'\0'*(-len(blob)%4))
    view=dict(buffer=0,byteOffset=len(blob),byteLength=len(data))
    if target:view['target']=target
    blob.extend(data)
    blob.extend(b'\0'*(-len(blob)%4))
    doc['bufferViews'].append(view)
    return len(doc['bufferViews'])-1

def get_vec(doc,blob,num,cols):
    a=doc['accessors'][num]; view=doc['bufferViews'][a['bufferView']]
    assert a['componentType']==5126 and 'sparse' not in a
    return np.ndarray((a['count'],cols),'<f4',blob,view.get('byteOffset',0)+a.get('byteOffset',0),(view.get('byteStride',4*cols),4))

def add_vec(doc,blob,rows,name):
    ref=add_view(doc,blob,np.ascontiguousarray(rows,dtype='<f4').tobytes(),34962)
    doc['accessors'].append(dict(bufferView=ref,componentType=5126,count=len(rows),type=name))
    return len(doc['accessors'])-1

def srgb(color):
    return np.clip(np.asarray(color),0,1)**(1/2.2)

def linear(color):
    return np.clip(np.asarray(color),0,1)**2.2

def grain(w,h,seed=628):
    rng=np.random.default_rng(seed)
    def field(cols,rows):
        small=Image.fromarray(rng.integers(32,225,(rows,cols),dtype='uint8'))
        tiled=np.tile(small,(3,3))
        im=Image.fromarray(tiled).resize((w*3,h*3),Image.Resampling.BICUBIC).crop((w,h,2*w,2*h))
        return np.asarray(im,dtype=float)/255-.5
    return .11*field(19,79)+.12*field(54,177)+.12*field(9,13)+.085*field(w,h)

def strokes():
    a=grain(256,256)
    y,x=np.mgrid[:256,:256]
    p=.023*(np.sin(x*.33+y*.96)*np.sin(y*.071)+np.sin(x*.067+y*.184))
    im=np.clip(237+235*(a+p),151,255).astype(np.uint8)
    return encode(Image.fromarray(np.dstack((im,im,np.minimum(im+2,255))).astype('uint8')), 'PNG')

def encode(im,format):
    out=io.BytesIO()
    im.save(out,format,quality=94)
    return out.getvalue()

def map_texture(raw,key):
    with Image.open(io.BytesIO(raw)) as im:
        a=np.asarray(im.convert('RGB'),dtype=float)/255
        l=a@np.array([.27,.58,.15])
        dark=np.clip((.72-l)*1.58,0,.56)
        shift=[.046,.008,.054] if 'asphalt' in key else [.05,.013,.037]
        out=a+np.array(shift)+dark[:,:,None]*np.array([-.069,-.063,.092])
        out+=grain(im.width,im.height,51)[:,:,None]*.67
        return encode(Image.fromarray(np.round(np.clip(out,0,1)*255).astype('uint8')), 'PNG')

def transform(raw,key,texture):
    doc,blob=glb_read(raw)
    textured=set()
    for i,material in enumerate(doc.get('materials',[])):
        pbr=material.get('pbrMetallicRoughness',{})
        name=material.get('name','').casefold()
        if material.get('alphaMode','OPAQUE')!='OPAQUE' or 'baseColorFactor' not in pbr:continue
        rgb=srgb(pbr['baseColorFactor'][:3])
        shade=None
        if any(s in name for s in ('foliage','broadleaf green','leaf underside','sunlit green')) and 'tree' in key:
            if 'vertex' not in name:
                shade={'leaf underside':(.60,.61,.25),'sunlit green':(.91,.82,.29),'broadleaf green':(.76,.74,.28)}.get(name)
        elif any(s in name for s in ('plaster','limestone','sagewall','sandstone','brick','paver','mortar','cream','stone','sand')):
            l=rgb@np.array([.27,.58,.15])
            if l>.43:
                shade=rgb*.87+np.array([.157,.103,.113])
                if 'brick' in name:shade+=np.array([.041,-.009,-.035])
                if not 'baseColorTexture' in pbr:textured.add(i)
        elif any(s in name for s in ('roof','iron','timber','aged oak','wooddark','bronze','pine')):
            shade=rgb*.9+np.array([.051,.029,.062])
        elif 'glass' in name or 'glaze' in name:
            if 'clay' not in name:shade=rgb*.95+np.array([.037,.024,.061])
        if shade is not None:
            pbr['baseColorFactor']=[*linear(shade).tolist(),pbr['baseColorFactor'][3]]
    tex_id=None
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            attrs=prim['attributes']
            if key=='k-bakery-cream-awning-lod0-v1r2':
                ref=attrs.get('COLOR_0')
                if ref is not None:
                    vals=get_vec(doc,blob,ref,4 if doc['accessors'][ref]['type']=='VEC4' else 3).copy()
                    s=srgb(vals[:,:3])
                    weight=np.clip((s[:,0]-s[:,2]-.12)*3.5,.0,1)[:,None]
                    target=np.array([1,.89,.64])*(1-weight)+np.array([1,.675,.22])*weight
                    vals[:,:3]=linear(.3*s+.7*target)
                    attrs['COLOR_0']=add_vec(doc,blob,vals,doc['accessors'][ref]['type'])
            if key=='one-front-street-tree' and 'COLOR_0' in attrs and 'foliage' in doc['materials'][prim.get('material',0)].get('name',''):
                ref=attrs['COLOR_0']; typ=doc['accessors'][ref]['type']
                vals=get_vec(doc,blob,ref,4 if typ=='VEC4' else 3).copy()
                c=srgb(vals[:,:3])
                vals[:,:3]=linear(c*.73+np.array([.292,.177,.035]))
                attrs['COLOR_0']=add_vec(doc,blob,vals,typ)
            if prim.get('material') not in textured or 'NORMAL' not in attrs:continue
            if tex_id is None:
                images=doc.setdefault('images',[])
                images.append(dict(bufferView=add_view(doc,blob,texture),mimeType='image/png'))
                textures=doc.setdefault('textures',[])
                textures.append(dict(source=len(images)-1));tex_id=len(textures)-1
            normals=get_vec(doc,blob,attrs['NORMAL'],3).copy()
            pos=get_vec(doc,blob,attrs['POSITION'],3).copy()
            axis=np.abs(normals).argmax(axis=1)
            uv=np.stack((np.where(axis==0,pos[:,2],pos[:,0]),np.where(axis==1,pos[:,2],pos[:,1])),axis=1)*.92
            attrs["TEXCOORD_0"]=add_vec(doc,blob,uv,'VEC2')
            doc['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']=dict(index=tex_id,texCoord=0)
    return glb_write(doc,blob),len(textured)
