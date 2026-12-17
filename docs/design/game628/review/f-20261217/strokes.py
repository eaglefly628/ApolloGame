from pathlib import Path
import hashlib,json
import shutil,sys
base=Path(sys.argv[1])
out=Path(sys.argv[2])
info=json.loads((base/'build-info.json').read_text())
assert info['buildId']=='G628-F-OBJECT-1a2ab9346a050bb9'
shutil.copytree(sys.argv[1],out)
digest=hashlib.sha256()
def change(name,pairs):
 s=(base/'assets'/name).read_text()
 for old,new in pairs:
  assert s.count(old)==1,old
  s=s.replace(old,new)
 (out/'assets'/name).write_text(s)
 digest.update(s.encode())
change('f-profiles.mjs', [('  if ([id,asset,mesh,material]', '''  if(!asset && primitiveFamilies[0][1].test(id))return 'paving';
  if ([id,asset,mesh,material]'''),('const primitiveFamilies=[',"""const primitiveFamilies=[
  ['paving',/(^|\\/)surface-(sidewalk|backwalk|shop-footing|yards|cross-block-service|road-near|road-far)-/],"""),
 ('  plaster:{scale:',"""  paving:{scale:4,grain:.145,hue:[1.035,1.005,1.025],rough:.84,edge:.1,shadow:.31,ink:'#755583'},
  canopy:{scale:6,grain:.32,hue:[1.08,1.04,.98],rough:.8,edge:.25,shadow:.24,ink:'#486155'},
  bark:{scale:6,grain:.33,hue:[1.14,1.02,1.03],rough:.84,edge:.24,shadow:.30,ink:'#60364a'},
  uniform:{scale:8,grain:.29,hue:[1.06,1.025,1.045],rough:.84,edge:.24,shadow:.25,ink:'#653754'},
  plaster:{scale:"""),
 ('  if (!assetScope.test(asset))',"""  if(asset==='f-street-leaves')return 'canopy';
  if(asset==='tree'||asset==='one-front-street-tree'){
    if(material.includes('bark'))return 'bark';
    if(/foliage|green|leaf/.test(material))return 'canopy';
  }
  if (!assetScope.test(asset))""")])
change('f-style.mjs', [
 ('mesh.isInstancedMesh || mesh.userData.fWaxHull',"(mesh.isInstancedMesh&&entity!=='surface-sidewalk-batch') || mesh.userData.fWaxHull"),
 ('for(const [id,mesh] of view.meshes??[])', '''for(const [signature,batch] of view.batches?.batches??[]){
        if(/r2-(flagstone|rear-setts|asphalt)/.test(signature))discover(batch.mesh,'surface-sidewalk-batch','',ShaderMaterial,live);
      }
      for(const [id,mesh] of view.meshes??[])'''),
("textile?'cloth'","textile?'uniform'"),
 ('uniform vec2 fOrigin;', 'uniform vec2 fOrigin; uniform vec4 waxAxis;'),
 ('fOrigin:{value:origin}',"""waxAxis:{value:({paving:[.58,.815,6,21],canopy:[.77,.64,6.5,41],bark:[.16,.987,5.2,45],uniform:[.78,.63,10,46]})[family]||[1,0,0,0]},fOrigin:{value:origin}"""),
 ('diffuseColor.rgb*=fWaxHue*(1.0+fTone*fWaxControls.x);',"""diffuseColor.rgb*=fWaxHue*(1.0+fTone*fWaxControls.x);
  if(waxAxis.z>0.){
    vec2 q=mat2(waxAxis.x,-waxAxis.y,waxAxis.y,waxAxis.x)*fUV*waxAxis.zw+fOrigin;
    q.y+=.52*fNoise(q*vec2(.42,.073));
    float fade=1.-smoothstep(.44,1.18,max(length(dFdx(q)),length(dFdy(q))));
    float tooth=fNoise(q*vec2(4.4,2.4));
    float drag=fNoise(q);
    float light=smoothstep(.55,.90,drag+.23*(tooth-.5));
    float plum=1.-smoothstep(.08,.45,drag);
    diffuseColor.rgb*=1.-(waxAxis.w==21.?.155:.30)*plum*fade;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.855,.58),light*fade*(waxAxis.w==46.? .12 : (waxAxis.w==21.? .15 : .235)));
  }""")])
change('town-home-navigation-0cd86b8c363b.js', [('0.013,0.058,0.082,0.066,0.059','0.013,0.16,0.26,0.21,0.15'),
 ('float fWaxHash(vec3 q)', 'float fWaxHash(vec3 q)'),
 ('diffuseColor.rgb *= 1. + fWaxGrain * (fiber * attenuation + .42 * swath);',"""diffuseColor.rgb *= 1. + fWaxGrain * (fiber * attenuation + .32 * swath);
        if(fWaxGrain>.1){
          vec2 q=vec2(paper.x+.52*paper.z, paper.y+.24*paper.z);
          q=mat2(.79,-.61,.61,.79)*q*vec2(6.,35.);
          vec2 cell=floor(q), w=smoothstep(vec2(0.),vec2(1.),fract(q));
          float v=mix(mix(fWaxHash(vec3(cell,3)),fWaxHash(vec3(cell+vec2(1,0),3)),w.x),
                      mix(fWaxHash(vec3(cell+vec2(0,1),3)),fWaxHash(vec3(cell+1.,3)),w.x),w.y);
          float visible=1.-smoothstep(.55,1.7,max(length(dFdx(q)),length(dFdy(q))));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.88,.70),visible*fWaxGrain*.50*smoothstep(.54,.95,v));
        }""")])
info.update(strokeParent=info['buildId'],fingerprint=digest.hexdigest(),buildId='G628-F-STROKES-'+digest.hexdigest()[:16])
(out/'build-info.json').write_text(json.dumps(info))
print(info['buildId'])
