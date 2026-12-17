from pathlib import Path
import hashlib,json
import shutil,sys
root=Path(sys.argv[1])
out=Path(sys.argv[2])
info=json.loads((root/'build-info.json').read_text())
assert info['buildId']=='G628-F-STROKES-846e50d34fec03fb'
shutil.copytree(sys.argv[1],out)
p='assets/f-style.mjs'
a=(root/p).read_text()
def swap(s,x,y):
 assert s.count(x)==1,x
 return s.replace(x,y)
a=swap(a,'uniform vec4 waxAxis;', 'uniform vec4 waxAxis;uniform float fRecipe;uniform float fLongY;')
a=swap(a,'vec2 fBrush=', 'if(fRecipe==0.){ vec2 fBrush=')
a=swap(a,'`;'+'\nconst shade=', '}else{\n'+Path('pigment.glsl').read_text()+'}\n`;\nconst shade=')
a=swap(a,'waxAxis:{value:',"""fRecipe:{value:({bark:0,canopy:0,plaster:1,brick:2,wood:3,paving:4,uniform:5,cloth:5,foliage:6,ceramic:7,crust:8,stone:9,asphalt:10})[family]??9},
      fLongY:{value:/post|upright|jamb|leg|frame|stile|pillar|shutter/i.test(base.name)?1:0},
      waxAxis:{value:""")
a=swap(a,"const family=textile?'uniform':", "const family=entity==='surface-road-batch'?'asphalt':textile?'uniform':")
a=swap(a,"entity!=='surface-sidewalk-batch'", "!['surface-sidewalk-batch','surface-road-batch'].includes(entity)")
a=swap(a,"discover(batch.mesh,'surface-sidewalk-batch'", "discover(batch.mesh,signature.includes('asphalt')?'surface-road-batch':'surface-sidewalk-batch'")
a=swap(a,'function decorate(base, family, owner)', 'function decorate(base, family, owner, upright)')
a=swap(a,'fLongY:{value:/post|upright|jamb|leg|frame|stile|pillar|shutter/i.test(base.name)?1:0}', 'fLongY:{value:upright?1:0}')
a=swap(a,'function lease(base,family,owner) {const slot=family+"|"+owner;', 'function lease(base,family,owner,upright) {const slot=family+"|"+owner+"|"+upright;')
a=swap(a,'material:decorate(base,family,owner)', 'material:decorate(base,family,owner,upright)')
a=swap(a,"const token=lease(base,family,textile?entity:'');","""let upright=false;
      if(family==='wood'){
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
        const {max,min}=mesh.geometry.boundingBox;
        upright=max.y-min.y>1.17*Math.max(max.x-min.x,max.z-min.z);
      }
      const token=lease(base,family,textile?entity:'',upright);""")
(out/p).write_text(a)
prof='assets/f-profiles.mjs'
b=swap((root/prof).read_text(),'  paving:{',"""  asphalt:{scale:4,grain:.09,hue:[1.01,.99,1.025],rough:.94,edge:.08,shadow:.21,ink:'#666278'},
  paving:{""")
b=swap(b,"  if (!assetScope.test(asset))","""  if(/sagewall|wall.?finish|stucco/.test(material))return 'plaster';
  if(/canvas|awning|cotton|cloth|textile/.test(material))return 'cloth';
  if (!assetScope.test(asset))""")
b=swap(b,'chalk|text|price','chalk|text(?!ile)|price')
(out/prof).write_text(b)
host='assets/town-home-navigation-0cd86b8c363b.js'
s=(root/host).read_text()
s=swap(s,'q=mat2(.79,-.61,.61,.79)*q*vec2(6.,35.);','''q=vec2(q.x+.05*sin(q.y*5.),q.y+.03*sin(q.x*6.))*vec2(8.,34.);''')
s=swap(s,'vec3(1.,.88,.70),visible*fWaxGrain*.50*smoothstep(.54,.95,v)', '''mix(vec3(.82,.86,1.),vec3(1.,.78,.46),smoothstep(-.12,.12,diffuseColor.r-diffuseColor.b)),
            visible*fWaxGrain*(.13+.48*sqrt(max(0.,dot(diffuseColor.rgb,vec3(.28,.56,.16)))))*smoothstep(.44,.91,v)''')
s=swap(s,'* (fiber * attenuation + .32 * swath)', '* (fiber * attenuation + .14 * swath)')
(out/host).write_text(s)
info['pigmentParent']=info['buildId']
info['fingerprint']=hashlib.sha256((a+b+s).encode()).hexdigest()
info['buildId']='G628-F-PIGMENT-'+info['fingerprint'][:16]
(out/'build-info.json').write_text(json.dumps(info))
print(info['buildId'])
