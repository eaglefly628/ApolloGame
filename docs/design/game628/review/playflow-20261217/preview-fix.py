import shutil
import package_tools as package
"""Keep the salon preview and the existing uncover-hair action on the same body."""
from pathlib import Path
import json,runpy,subprocess,tempfile
here=Path(__file__).resolve().parent
ops=vars(package)
base=here/'dist/G628-PLAYFLOW-REVIEW-5c421d0dcfa2daed'
meta=ops['verify'](base)
ui=package.H/'game628-review63-art-ui-20261213'
src=(ui/'first-look.ts').read_text()
def compile_fit(source):
    return subprocess.check_output([package.H.parent/'node_modules/.bin/esbuild','--bundle','--format=esm','--minify','--target=es2022','--loader=ts','--sourcefile=first-look.ts'],input=source.encode(),cwd=ui)
path='appearance-preview/avatar-ui-assets/first-look.js'
assert compile_fit(src)==(base/path).read_bytes()
anchor="    ready=false;\n    if(target)host.apply(target);"
assert src.count(anchor)==1
src=src.replace(anchor,"""    // Changing hair sets avatar.hat to 1. Keep that same uncovered model
    // through every salon step, including Back and re-selecting a colour.
    if(target && id.startsWith('hair/')){
      target={...target,body:target.body.slice(0,2)+'1'+target.body.slice(3)};
    }
"""+anchor)
with tempfile.TemporaryDirectory(dir=base.parent) as tmp:
    site=Path(tmp)/'site'
    shutil.copytree(base,site)
    (site/path).write_bytes(compile_fit(src))
    fp=ops['fingerprint'](site)
    name='G628-AVATAR-READY-'+fp[:16]
    meta.update(buildId=name,fingerprint=fp,previewParent=base.name)
    ops['write'](site/'build-info.json',meta)
    target=base.parent/name
    if not target.exists():site.rename(target)
    ops['verify'](target)
    print(target)
