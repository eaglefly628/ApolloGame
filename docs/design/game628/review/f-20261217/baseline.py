"""Validate the pinned Game628 local preview, or fork it without changing its parent."""
from pathlib import Path
from hashlib import sha256
from urllib.request import urlopen
from urllib.parse import quote
import json,sys,shutil
here=Path(__file__).resolve().parent
def digest(data):
    return sha256(data).hexdigest()
def snapshot(root):
    result={}
    for path in sorted(root.rglob('*')):
        if path.is_symlink(): raise SystemExit(f'Unpinned symlink {path}')
        if path.is_file() and path.name!='.DS_Store':
            result[path.relative_to(root).as_posix()]=digest(path.read_bytes())
    return result
def fingerprint(files):
    return digest(json.dumps(files,sort_keys=True,separators=(',',':')).encode())
def check(files):
    diff=[k for k in sorted(set(files)|set(expected)) if files.get(k)!=expected.get(k)]
    if diff: raise SystemExit(f'{len(diff)} mismatches: '+str(diff[:8]))
    print('OK',pin['buildId'],len(files),fingerprint(files))
if __name__=='__main__':
    pin=json.loads((here/'current.json').read_text())
    root=here.parents[4]/'handoffs'/pin['path']
    expected=json.loads((here/pin['manifest']).read_text())
    if fingerprint(expected)!=pin['sha256']: raise SystemExit('Manifest mismatch')
    action,*args=sys.argv[1:] or ['check']
    if action=='check':
        check(snapshot(Path(args[0]) if args else root))
    elif action=='fork' and len(args)==1:
        check(snapshot(root))
        target=Path(args[0]).resolve()
        if target.exists() or root in target.parents: raise SystemExit('Need a new independent folder')
        shutil.copytree(root,target,symlinks=True)
        check(snapshot(target))
        (target.parent/(target.name+'.parent.json')).open('x').write(json.dumps(pin,indent=2))
    elif action=='live':
        port=int(args[0]) if args else pin['port']
        def fetch(key):
            with urlopen(f'http://127.0.0.1:{port}/'+quote(key),timeout=12) as resp:
                return resp.read()
        live=json.loads(fetch('build-info.json'))['buildId']
        if live!=pin['buildId']: raise SystemExit('Different build '+live+' expected '+pin['buildId'])
        check({k:digest(fetch(k)) for k in expected})
    elif action=='serve':
        check(snapshot(root))
        from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
        from functools import partial
        class Handler(SimpleHTTPRequestHandler):
            def end_headers(self):
                self.send_header('Cache-Control','no-store')
                super().end_headers()
        ThreadingHTTPServer(('127.0.0.1',pin['port']),partial(Handler,directory=str(root))).serve_forever()
    else: raise SystemExit('check [folder] | fork new-folder | live [port] | serve')
