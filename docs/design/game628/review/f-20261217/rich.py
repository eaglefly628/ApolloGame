from pathlib import Path
import hashlib,json,sys
import shutil,sys
base=Path(sys.argv[1])
out=Path(sys.argv[2])
if out.exists(): raise FileExistsError(out)
shutil.copytree(sys.argv[1],out)
info=json.loads((base/'build-info.json').read_text())
def patch(a,b,c):
 assert a.count(b)==1,b
 return a.replace(b,c)
files={}
def save(path,s):
 (out/path).write_text(s)
 files[path]=hashlib.sha256(s.encode()).hexdigest()
style='assets/f-style.mjs'
a=(base/style).read_text()
a=patch(a,'}\n`;\nconst shade=',Path('dry.glsl').read_text()+'}\n`;\nconst shade=')
a=patch(a,'`;\nfunction linearColor',Path('light.glsl').read_text()+'`;\nfunction linearColor')
save(style,a)
prof='assets/f-profiles.mjs'
b=(base/prof).read_text()
b=patch(b,'  if (!assetScope.test(asset))',"""  if(/cream-awning|canopy-board/.test(asset)&&/paint|cream|canvas|fabric|awning/.test(material))return 'cloth';
  if(/rear-rustic-round|rear-diagonal-long/.test(asset))return 'crust';
  if(/bakery-pantry/.test(asset)&&material==='paint')return 'wood';
  if(/porch|home-suite|bakery|tea-pantry|florist/.test(asset)){
    if(/paintred|peach|ivory|sage|dusty ochre/.test(material))return 'plaster';
    if(/green trim|willow|wicker|honey|joinery/.test(material))return 'wood';
    if(/glaze|terra/.test(material))return 'ceramic';
  }
  if (!assetScope.test(asset))""")
save(prof,b)
host='assets/town-home-navigation-0cd86b8c363b.js'
s=(base/host).read_text()
s=patch(s,'float fWaxFacing =',"""float paperLight=dot(outgoingLight,vec3(.3,.55,.15));
        outgoingLight=outgoingLight*vec3(1.21,1.08,1.02)+smoothstep(.008,.22,paperLight)*vec3(.040,.009,.027);
        float fWaxFacing =""")
s=patch(s,'float fWaxRimFade = 1. - smoothstep(.022, .165','float fWaxRimFade = 1. - smoothstep(.075, .36')
s=patch(s,'vec2(8.,34.)','vec2(7.,42.)')
s=patch(s,'visible*fWaxGrain*(.13+.48*sqrt','visible*fWaxGrain*(.24+.84*sqrt')
s=patch(s,'diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.82',"""vec2 dry=mat2(.83,-.56,.56,.83)*vec2(paper.x+.4*paper.z,paper.y);
          vec2 cell2=floor(dry*vec2(8.,49.));
          float fleck=fWaxHash(vec3(cell2,1.));
          diffuseColor.rgb+=vec3(.066,.050,.03)*smoothstep(.78,.98,fleck)*visible;
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.82""")
save(host,s)
info.update(artParent=info['buildId'],richFiles=files)
info['fingerprint']=hashlib.sha256(json.dumps([info["artParent"],files],sort_keys=True).encode()).hexdigest()
info['buildId']='G628-F-RICH-'+info['fingerprint'][:16]
(out/'build-info.json').write_text(json.dumps(info))
print(info['buildId'])
