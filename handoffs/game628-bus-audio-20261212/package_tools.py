"""Fingerprint and compile the frozen Game628 transit overlays."""
import hashlib
import json
import subprocess


def digest(data):
    return hashlib.sha256(data).hexdigest()


def files(root):
    return {path.relative_to(root).as_posix(): digest(path.read_bytes())
            for path in root.rglob('*') if path.is_file() and path.name != 'build-info.json'}


def fingerprint(checksums):
    return digest(json.dumps(checksums, sort_keys=True).encode())


def bundle(repo, entry, output):
    subprocess.run(['node', '-e', """
      const [entry, outfile] = process.argv.slice(1);
      require('esbuild').buildSync({entryPoints:[entry], outfile, bundle:true,
        format:'esm', target:'es2022', logLevel:'info'});
    """, entry, output], cwd=repo, check=True)


def write_manifest(path, metadata):
    path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
