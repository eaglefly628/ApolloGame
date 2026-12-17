"""Add a weather and daylight review layer to the pinned dual-street scene."""
from pathlib import Path
import json
import sys

ROOT = Path(sys.argv[1]).resolve()
SITE = ROOT / 'site'
SNOW_TRACKS = json.loads((Path(__file__).resolve().parent / 'snow-tracks.json').read_text(encoding='utf-8'))
MODES = [('clear','晴朗'),('cloudy','阴天'),('wind','季风阵风'),('humid','回南潮湿'),('rain','小雨'),('shower','雷阵雨'),
         ('storm','暴风雨'),('typhoon','台风风雨'),('snow','飘雪')]


def button(id, label, action):
    return {'type':'Button','id':id,'props':{'label':label,'action':action,'kind':'quiet'}}


for path in ('scenes/crowd-street.json', 'weather-cases/alternate/scenes/crowd-street.json'):
    scene = json.loads((SITE / path).read_text(encoding='utf-8'))
    entities = scene['manifest']['entities']
    retired = {key for key in entities if key.startswith('weather-snow-pavement-')}
    related = {key for key, entity in entities.items() if entity.get('Effect', {}).get('targetEntity') in retired}
    for key in retired | related:
        del entities[key]
    for preset in scene['environment']['presets'].values():
        preset['patches'] = [patch for patch in preset['patches'] if patch['entity'] not in retired]
    scene['assets'] = [asset for asset in scene['assets'] if asset['key'] not in {'snow-pavement-0', 'snow-pavement-1'}]
    scene['snowTracks'] = SNOW_TRACKS
    scene['weatherCycle'] = True
    art = SITE / 'art/weather-cycle'
    for image in json.loads((art / 'index.json').read_text(encoding='utf-8'))['assets']:
        scene['assets'].append({'kind':'texture','key':image['id'],'src':'/art/weather-cycle/'+image['path'],
                                'colorSpace':image['spec']['colorSpace']})
    entities['cycle-sun-disc'] = {
        'Transform3D':{'x':0,'y':14,'z':-42},
        'Mesh3D':{'shape':'sphere','width':.84,'height':.84,'frontTint':0xffedb5},
        'Material3D':{'preset':'matte','shading':'flat','color':0xffedb5,'transparent':True},
        'Color':{'tint':0xffffff,'alpha':1},
        'Visibility':{'visible':False}
    }
    for i in range(16):
        entities[f'cycle-leaf-{i}'] = {
            'Transform3D': {'x':-9.2 + i*.96,'y':.03,'z':1.8 + (i%5)*.34,'rotY':i*1.6},
            'Mesh3D':{'shape':'sphere','width':1,'height':1,'depth':1,'frontTint':0xcb8a45},
            'Material3D':{'preset':'matte','shading':'flat','color':0xcb8a45},
            'Visibility':{'visible':False}
        }
    weather = next(n for n in scene['layout']['children'] if n['id']=='weather-controls')
    weather['children'] = [weather['children'][0]] + [button('cycle-'+k,v,'cycle.weather.'+k) for k,v in MODES]
    footer = next(n for n in scene['layout']['children'] if n['id']=='footer')
    footer['children'] = [
        {'id':'cycle-clock','type':'Label','props':{'text':'08:00 · 晴朗','size':14,'color':'text'},'layout':{'width':117}},
        {'id':'cycle-time','type':'Slider','props':{'action':'cycle.time','min':0,'max':1439,'step':1,'value':480},'layout':{'flex':1}},
        *[button('cycle-time-'+str(t),name,'cycle.at.'+str(t)) for t,name in [(360,'日出'),(720,'正午'),(1080,'日落'),(1320,'夜空')]],
        button('cycle-auto','全天播放','cycle.auto'),
        button('cycle-sky','看天空','cycle.sky'),
    ]
    (SITE / path).write_text(json.dumps(scene,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
