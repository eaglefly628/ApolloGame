"""Create or apply a frozen F increment without changing its source build."""
import argparse,hashlib,json,shutil,tempfile,zipfile
from pathlib import Path

def digest(raw):return hashlib.sha256(raw).hexdigest()

def file_sha(path):return digest(path.read_bytes()) if path.is_file() else None

def write_increment(parent,site,output):
    changes={}
    output.parent.mkdir(exist_ok=True,parents=True)
    with zipfile.ZipFile(output,'x',compression=zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(site.rglob('*')):
            if not file.is_file():continue
            rel=file.relative_to(site).as_posix()
            data=file.read_bytes()
            before=file_sha(parent/rel);after=digest(data)
            if before==after:continue
            archive.writestr('overlay/'+rel,data)
            changes[rel]=dict(before=before,after=after,bytes=len(data))
        receipt=dict(parent=json.loads((parent/'build-info.json').read_bytes())['buildId'],
                     candidate=json.loads((site/'build-info.json').read_bytes())['buildId'],files=changes)
        archive.writestr('receipt.json',json.dumps(receipt,ensure_ascii=False,indent=2))
    print(len(changes),'files',output.stat().st_size,'compressed bytes',output)

def apply(archive_path,parent,out):
    parent, out = parent.resolve(), out.resolve()
    if out.exists() or out.is_relative_to(parent):
        raise ValueError('Choose a new output directory outside the parent build')
    parent_info=json.loads((parent/'build-info.json').read_bytes())
    out.parent.mkdir(exist_ok=True,parents=True)
    with zipfile.ZipFile(archive_path) as archive,tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        receipt=json.loads(archive.read('receipt.json'))
        assert parent_info['buildId']==receipt['parent']
        stage=Path(tmp)/'stage'
        shutil.copytree(parent,stage)
        for rel,change in receipt['files'].items():
            path=Path(rel)
            assert not path.is_absolute() and '..' not in path.parts
            file=stage/path
            assert file_sha(file)==change['before'],rel
            raw=archive.read('overlay/'+rel)
            assert digest(raw)==change['after'],rel
            file.parent.mkdir(exist_ok=True,parents=True)
            file.write_bytes(raw)
        stage.rename(out)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['pack','apply'])
    parser.add_argument('parent',type=Path)
    parser.add_argument('target',type=Path)
    parser.add_argument('archive',type=Path)
    args=parser.parse_args()
    if args.mode=='pack':write_increment(args.parent,args.target,args.archive)
    else:apply(args.archive,args.parent,args.target)
