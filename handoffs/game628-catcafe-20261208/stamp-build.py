from pathlib import Path
import hashlib,json
HERE=Path(__file__).resolve().parent
rows=[]
for p in sorted(HERE.rglob('*')):
    if not p.is_file() or any(x in p.relative_to(HERE).parts for x in ['dist','evidence','fixtures','__pycache__']):continue
    if p.name.startswith(('.', 'verify','build-')) or p.name in ['INHERITED-SOURCE.json','SOURCE-MANIFEST.json','PUBLIC-SOURCE-MANIFEST.json']:continue
    if p.suffix not in ['.ts','.mjs','.json','.html','.css','.glb','.png','.jpg','.gltf','.bin']:continue
    if '.test.' in p.name:continue
    data=p.read_bytes();rows.append({'path':p.relative_to(HERE).as_posix(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
fingerprint=hashlib.sha256(json.dumps(rows,sort_keys=True,separators=(',',':')).encode()).hexdigest()
meta={'buildId':'G628-CATCAFE-R1-'+fingerprint[:16],'fingerprint':fingerprint,'engine':'daa00abb25b9891f5e2afc83cdfc463ef3749e4a','sourceR4':'G628-P0-INTEGRATED-R4-a3f1b403970b6a86','cartStateVersion':2,'causalExtensionVersion':2,'cafeExtensionVersion':1,'sourceCausal':'G628-CAUSAL-BIKE-R2-fffafd088f10f43c','files':rows}
for p in [HERE/'build-meta.json',HERE/'public/build-info.json']:
    p.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
print(meta['buildId'])
