"""Restore the exact public inputs from this handoff's unpacked runtime/web."""
from pathlib import Path
import argparse,hashlib,json,shutil
HERE=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
    p=argparse.ArgumentParser();p.add_argument('--web',required=True);p.add_argument('--target');p.add_argument('--check',action='store_true');a=p.parse_args()
    rows=json.loads((HERE/'PUBLIC-SOURCE-MANIFEST.json').read_text());web=Path(a.web).resolve();target=Path(a.target).resolve() if a.target else HERE/'public'
    # Validate all inputs before writing; do not overwrite a different asset.
    for r in rows:
        src=web/r['path'];dst=target/r['path']
        assert src.is_file() and sha(src)==r['sha256'],r['path']+' does not match runtime'
        assert not dst.exists() or sha(dst)==r['sha256'],r['path']+' would overwrite a different file'
    if not a.check:
        for r in rows:
            dst=target/r['path'];dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(web/r['path'],dst)
    print(json.dumps({'verified':len(rows),'restored':0 if a.check else len(rows)}))
if __name__=='__main__':main()
