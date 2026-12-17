from pathlib import Path
import json, hashlib, copy, re
base=Path(__file__).resolve().parent
source=base.parent/'afternoon/dist'
out=base/'dist'
def patch(text,old,new):
    assert text.count(old)==1,old
    return text.replace(old,new)
def write(name,data):
    (out/name).write_text(json.dumps(data,ensure_ascii=False))
world=json.loads((source/'world.json').read_text())
index=json.loads((source/'stream-index.json').read_text())
entities=world['entities']
visible=[]
def model(name,x,z):
    data=(base/(name+'.glb')).read_bytes()
    path='art/'+name+'.glb'
    (out/path).write_bytes(data)
    key='home-suite-'+name
    index['assets'][key]=dict(kind='model',src='/'+path,bytes=len(data))
    visible.append(key)
    entities[key]=dict(Transform3D=dict(x=x,y=0,z=z),Model3D=dict(modelKey=key,scale=1),Visibility=dict(visible=False))
def proxy(name,x,z,w,d):
    item=copy.deepcopy(entities['home-proxy-sofa-footprint'])
    item['Transform'].update(x=x,y=z)
    item['Shape'].update(width=w,height=d)
    entities['home-proxy-'+name]=item
def trim(name,x,y,z,w,h,d,color):
    key='home-suite-'+name
    visible.append(key)
    entities[key]=dict(Transform3D=dict(x=x,y=y,z=z),Mesh3D=dict(shape='box',width=w,height=h,depth=d,frontTint=color),Material3D=dict(color=color,roughness=.8),Visibility=dict(visible=False))
model('bath',43.84,-64.72)
model('pine-bed',51.71,-59.99)
proxy('bed',51.71,-59.99,1.97,.98)
proxy('room-left',46.5,-62.85,.13,4.1)
proxy('bath-front',45.18,-59.26,2.74,.15)
proxy('bath-left',43.79,-62,.11,5.5)
proxy('bath-back',45.15,-64.77,2.7,.1)
proxy('tub',44.84,-64,1.74,1.06)
proxy('vanity',46.08,-62.69,.66,1.09)
proxy('fern',44.23,-62.43,.39,.39)
proxy('toilet',44.29,-60.96,.91,.57)
for key in ['r4-left-wall','r4-skirting-left']:
    entities[key]['Mesh3D']['depth']=4.08
    entities[key]['Transform3D']['z']=-62.84
trim('jamb',46.5,1.12,-60.8,.17,2.24,.11,0x526441)
trim('edge',46.5,.22,-59.4,.17,.44,.13,0x526441)
trim('threshold',46.5,.025,-60.1,.2,.05,1.32,0x9c5a2e)
# The wider camera reveals the ground beyond the cutaway facades.
trim('lawn',48,-.19,-61,32,.16,22,0x889d54)
trim('front-grass',48,.002,-58.18,12,.01,2.1,0x899c50)
for i in range(3):
    trim('step-'+str(i),49,.018,-59.05+i*.43,1.06,.025,.39,0xc9ad89)
entities['r4-p0-front-leaf']['Transform3D']['rotY']=-2.12
entities['home-proxy-door-leaf-open']['Transform'].update(x=48.25,y=-58.96)
entities['home-proxy-door-leaf-open']['Shape'].update(width=.59,height=.86)
write('world.json',world)
write('stream-index.json',index)
assets=source/'assets'
town,=assets.glob('town-home-navigation*.js')
host=town.read_text()
host=patch(host,'kx={x:48.36,y:-61.19}','kx={x:51.71,y:-59.99}')
host=patch(host,'Ni(this.player,at.bed)<.52','Math.hypot(Math.max(0,Math.abs(this.player.x-at.bed.x)-.98),Math.max(0,Math.abs(this.player.y-at.bed.y)-.49))<.62')
host=patch(host,'在沙发旁休息','上床休息')
host=patch(host,'for(const id of ["r4-entry-front"', 'for(const id of ['+json.dumps(visible)[1:-1]+',"r4-entry-front"')
host=patch(host,'Rl("/stream-index.json")','Rl("/stream-index.json?suite=1")')
host=re.sub(r'/world.json\?v=\w+', '/world.json?v='+hashlib.sha256((out/'world.json').read_bytes()).hexdigest()[:16],host)
room=(assets/'home-room.mjs').read_text().replace('minX:46.58','minX:43.87')
room=patch(room,'const reserved=[','''const reserved=[
  {x:46.98,z:-60.08,width:.85,depth:1.34},
  {x:51.71,z:-59.99,width:2,depth:1.02},
  {x:51.4,z:-60.85,width:1.5,depth:.65},''')
nav=(assets/'home-navigation.mjs').read_text()
nav=patch(nav,'pivotX: 50.28, pivotY: .68, pivotZ: -61.65,','pivotX: 48.31, pivotY: .68, pivotZ: -61.92,')
nav=patch(nav,'distance: 7.35, yaw: -.10, pitch: .56, fov: 43','distance: 8.42, yaw: -.09, pitch: .57, fov: 44')
nav=patch(nav,'    const towardYard = smooth(51.35, 54.3, player.x);','''    const bath = 1 - smooth(45.65, 48.78, player.x);
    camera.pivotX -= 3.31*bath;
    camera.distance -= 1.7*bath;
    camera.pitch += .15*bath;
    camera.yaw += .035*bath;
    const towardYard = smooth(49.95, 54.3, player.x);''')
nav=patch(nav,"    if (place !== 'home') return '';","""    if (place !== 'home') return '';
    if (Math.abs(player.y+60.1)<.43 && Math.abs(player.x-46.5)<1.35)
      return player.x<46.5 ? '向右走 · 回小屋' : '向左走 · 去卫浴';""")
for filename,data in [('home-navigation.mjs',nav),('home-room.mjs',room),(town.name,host)]:
    (out/'assets'/filename).write_text(data)
meta=json.loads((source/'build-info.json').read_text())
meta['parent']=meta['buildId']
meta['fingerprint']=hashlib.sha256((host+nav+room+json.dumps(world)).encode()+(base/'bath.glb').read_bytes()+(base/'pine-bed.glb').read_bytes()).hexdigest()
meta['buildId']='G628-HOME-SUITE-'+meta['fingerprint'][:16]
write('build-info.json',meta)
print(meta['buildId'])
