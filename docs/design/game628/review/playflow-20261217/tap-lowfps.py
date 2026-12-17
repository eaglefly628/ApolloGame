import shutil
import package_tools as package
from pathlib import Path
import subprocess,runpy,tempfile,json,hashlib
here=Path(__file__).resolve().parent
ops=vars(package)
base=here/'dist/G628-AVATAR-READY-3be30e02c1ba8a00'
meta=ops['verify'](base)
source=package.H/'game628-tap-npc-fix-20261213/dist-r2'
record=ops['read'](source/'build-info.json')
assert record['tapLocomotion']['parent']==meta['previewParent']
assert record['fingerprint']==ops['fingerprint'](source)
changes=record['tapLocomotion']['changes']
diff=set(ops['files'](base).items())^set(ops['files'](source).items())
assert {k for k,v in diff}==set(changes)|{'appearance-preview/avatar-ui-assets/first-look.js'}
with tempfile.TemporaryDirectory(dir=base.parent) as tmp:
 site=Path(tmp)/'site'
 shutil.copytree(base,site)
 for path,h in changes.items():
  data=(source/path).read_bytes()
  assert hashlib.sha256(data).hexdigest()==h
  if path.endswith('.mjs'):
   js=data.decode()
   # Save the walking phase briefly even when a low-rate fade finishes before re-entry.
   js=js.replace('if (incomingWeight <= 0) action.reset();',"""if (actor==='player' && clip==='idle') state.tapStride={action:old,time:old.time,age:0};
  if (incomingWeight <= 0) {
    action.reset();
    if (actor==='player' && clip==='walk' && state.tapStride?.action===action && state.tapStride.age<.45) action.time=state.tapStride.time;
  }
  if (clip==='walk') delete state.tapStride;""").replace('  const blend = state.groundBlend;', '  if(state.tapStride) state.tapStride.age+=dt;\n  const blend = state.groundBlend;',1)
   js=js.replace('dt * 2.7','Math.min(dt * 2.7, .057 + .55 * Math.max(0,dt-.021))')
   data=js.encode()
  else:
   assert data.count(b'dt<=.06&&travel<.15')==1
   data=data.replace(b'dt<=.06&&travel<.15',b'dt<=.10&&travel<.15')
  h=hashlib.sha256(data).hexdigest()
  changes[path]=h
  subprocess.run(['node','--input-type=module','--check'],input=data,check=True)
  (site/path).unlink(missing_ok=True)
  (site/path).write_bytes(data)
  for entry in meta['files']:
   if entry['path']==path:entry.update(bytes=len(data),sha256=h)
 fp=ops['fingerprint'](site)
 name='G628-TAP-R3-'+fp[:16]
 meta.update(buildId=name,fingerprint=fp,tapParent=base.name,tapLocomotion=record['tapLocomotion'])
 ops['write'](site/'build-info.json',meta)
 target=base.parent/name
 if not target.exists():site.rename(target)
 ops['verify'](target)
 print(target)
