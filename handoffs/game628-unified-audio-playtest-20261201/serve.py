"""Serve the title, street and three activity scenes at one localhost origin."""
import argparse
from functools import partial
from http.server import ThreadingHTTPServer
import importlib.util
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

sys.dont_write_bytecode = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate_root', type=Path)
    parser.add_argument('--port', type=int, default=20947)
    args = parser.parse_args()
    root = args.candidate_root.expanduser().resolve()
    manifest = json.loads((root/'build.json').read_bytes())
    paths = {name: root/path for name,path in manifest['roots'].items()}
    street = paths['street']
    spec = importlib.util.spec_from_file_location('street_preview',street/'serve.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    class Preview(module.Preview):
        def translate_path(self,url):
            route = unquote(urlsplit(url).path)
            if route == '/build-info.json':
                return str(root/'build.json')
            activity = re.fullmatch(r'/activities/(board|fishing|bus)/(.*)', route)
            if activity:
                base = (paths[activity[1]]/'dist').resolve()
                candidate = (base/(activity[2] or 'index.html')).resolve()
                return str(candidate if candidate.is_relative_to(base) else root/'.missing')
            return super().translate_path(url)

    with ThreadingHTTPServer(('127.0.0.1',args.port),partial(Preview,directory=str(street))) as server:
        server.build_id = manifest['buildId']
        print(f'http://127.0.0.1:{args.port}/  {server.build_id}',flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
