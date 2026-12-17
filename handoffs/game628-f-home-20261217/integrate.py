import json,struct

def yard(source,out,host,root):
    index=json.loads((source/'stream-index.json').read_text())
    world=json.loads((source/'world.json').read_text())
    asset=(root/'yard.glb').read_bytes()
    (out/'art/yard.glb').write_bytes(asset)
    index['assets']['home-yard-border']=dict(kind='model',src='/art/yard.glb',bytes=len(asset))
    world['entities']['home-yard-border']=dict(Transform3D=dict(x=0,y=0,z=0),
        Model3D=dict(modelKey='home-yard-border',scale=1),Visibility=dict(visible=False))
    for name,entry in world['entities'].items():
        if name.startswith('annex-yard-leaf-'):
            entry['Material3D']['color']=0x95ad44 if name[-1] in '01' else 0x69863b
        if name in ('annex-yard-side','annex-yard-rear'):
            entry['Material3D']['color']=0xf5be86
    (out/'world.json').write_text(json.dumps(world,ensure_ascii=False))
    (out/'stream-index.json').write_text(json.dumps(index,ensure_ascii=False))
    return host.replace('for(const id of ["home-suite-bath"','for(const id of ["home-yard-border","home-suite-bath"')

def porch(source,out):
    path='art/street-facade-fit/rear-home.glb'
    raw=(source/path).read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    gltf=json.loads(raw[20:20+size])
    palette={'painted olive joinery':'427652','628 facade green timber':'427652',
             'grey olive plaster':'e8c786','dull reflected sky':'ffcf7e',
             'grey roof tile':'955339','smoked oak':'965332'}
    for mat in gltf['materials']:
        if mat['name'] in palette:
            rgb=bytes.fromhex(palette[mat['name']])
            mat['pbrMetallicRoughness']['baseColorFactor']=[(v/255)**2.2 for v in rgb]+[1]
    data=json.dumps(gltf,separators=(',',':')).encode()
    data+=b' '*(-len(data)%4)
    tail=raw[20+size:]
    (out/path).write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(data)+len(tail),len(data),b'JSON')+data+tail)
