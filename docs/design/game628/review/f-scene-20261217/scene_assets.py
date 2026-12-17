"""Replay the scene-owned assets and placements on the pinned F HOME input."""
import hashlib,json
from surfaces import glb_read, transform, strokes, map_texture
from props import bell,loaf,pantry,crown

def read(path):
    return json.loads(path.read_bytes())

def encoded(data):
    return (json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode()

def sha(data):
    return hashlib.sha256(data).hexdigest()

def make_assets(site):
    changes={}
    index=read(site/'stream-index.json')
    world=read(site/'world.json')
    entities=world['entities']
    day_materials=set()
    blocks=[]
    for chunk in index['chunks'][:5]:
        path=chunk['url'].lstrip('/')
        block=read(site/path)
        blocks.append((chunk,path,block))
        for eid,data in block['entities'].items():
            k=data.get('Model3D',{}).get('modelKey')
            if k and any(tag in eid for tag in ('r2-front','r2-rear','front-','house-','tree','street')):day_materials.add(k)
    for k in day_materials.copy():
        if not (site/index['assets'][k]['src'].lstrip('/')).suffix.lower()=='.glb':
            day_materials.remove(k)
    for k in ('baked-k-bakery-rear-diagonal-long-v2r2','baked-bakery-shelf-contact-0','baked-bakery-shelf-contact-1','baked-bakery-shelf-contact-2'):
        day_materials.add(k)
    # Referenced paths can be shared. Keep originals for every unstyled location.
    art='art/f-scene/'
    metrics={'batchModels':{},'maps':{},'manualPlacements':[]}
    def update(key,filename,raw):
        changes[art+filename]=raw
        prev=index['assets'].get(key,{})
        index['assets'][key]={**prev,'src':'/'+art+filename,'bytes':len(raw)}
    texture=strokes()
    for key in sorted(day_materials):
        source=index['assets'][key]['src'].lstrip('/')
        raw=(site/source).read_bytes()
        new,painted=transform(raw,key,texture)
        if glb_read(raw)[0]==glb_read(new)[0]:continue
        update(key,key+'.glb',new)
        metrics['batchModels'][key]={'source':source,'sha256':sha(raw),'plasterMaterials':painted}
    for key in ('r2-flagstone','r2-rear-setts','r2-asphalt','baked-bakery-floor-window','baked-bakery-plaster-and-tiles'):
        source=index['assets'][key]['src'].lstrip('/')
        raw=(site/source).read_bytes()
        update(key,key+'.png',map_texture(raw,key))
        metrics['maps'][key]=source
    for key,model in [('f-bakery-bell',bell()),('baked-f-bakery-pantry',pantry()),('f-street-leaves',crown()),
                      ('baked-k-bakery-rear-rustic-round-v1r2',loaf())]:
        raw=model.glb()
        update(key,key+'.glb',raw)

    def place(name,key,pos,chunk=None,front=False,scale=1,angle=0):
        x,y,z=pos
        instance=dict(Transform3D=dict(x=x,y=y,z=z,rotY=angle),Model3D=dict(modelKey=key,scale=scale))
        if chunk is None:
            assert name not in entities
            entities[name]=instance
        else:
            receipt,_,block=blocks[chunk]
            assert name not in block['entities']
            block['entities'][name]=instance
            if key not in receipt['models']:receipt['models'].append(key)
            if front:block['frontVisual'].append(name)
        metrics['manualPlacements'].append(dict(id=name,key=key,position=pos))
    place('f-bakery-entry-bell','f-bakery-bell',(58.51,2.79,.507),2,True)
    place('f-bakery-shelf-trim','baked-f-bakery-pantry',(60.35,0,-44.53))
    # Move only the visual tree and its matching proxy. Both entrances keep full width.
    _,_,center=blocks[2]
    tree=center['entities']['front-curb-tree-54']
    tree['Transform3D'].update(x=48.62,z=3.30,rotY=.24)
    entities['front-curb-tree-54-footprint']['Transform'].update(x=48.62,y=3.30)
    metrics['manualPlacements'].append(dict(id='front-curb-tree-54',position=[48.62,0,3.30],old=[53.77,0,3.25]))
    place('f-front-central-cut-leaves','f-street-leaves',(48.62,0,3.30),2,True,angle=.24)
    for block,x,scale,angle in [(0,10.97,.89,.47),(1,32.54,.90,2.32),(2,63.58,.88,1.11),(3,91.0,.94,2.83),(4,118.67,.87,1.53)]:
        z=3.32
        uid=f'f-front-tree-{block}'
        place(uid,'one-front-street-tree',(x,0,z),block,True,scale,angle)
        place(uid+'-cut-leaves','f-street-leaves',(x,0,z),block,True,scale,angle)
        proto=entities['front-curb-tree-54-footprint']
        entities[uid+'-footprint']={**proto,'Transform':{**proto['Transform'],'x':x,'y':z}}
    for chunk,path,block in blocks:changes[path]=encoded(block)
    changes['stream-index.json']=encoded(index)
    changes['world.json']=encoded(world)
    return changes,metrics
