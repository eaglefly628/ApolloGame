"""Serve the independent shop build and local street assets on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import os

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get('GAME628_SHOP_PORT', '19071'))

class Preview(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        route = urlsplit(path).path.rstrip('/')
        entry = {'': 'block-web/prototype/index.html', '/prototype': 'block-web/prototype/index.html',
                 '/appearance-preview': 'site/appearance-preview/index.html', '/build-info.json': 'build-info.json'}
        if route in entry:
            return str(HERE / entry[route])
        relative = Path(super().translate_path(path)).relative_to(HERE)
        for directory in ('web', 'block-web', 'site'):
            file = HERE / directory / relative
            if file.is_file():
                return str(file)
        return str(HERE / 'site' / relative)

    def list_directory(self, _path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Game628-Build', self.server.build_id)
        super().end_headers()

if __name__ == '__main__':
    identity = json.loads((HERE / 'build-info.json').read_text())
    with ThreadingHTTPServer(('127.0.0.1', PORT), partial(Preview, directory=str(HERE))) as server:
        server.build_id = identity['buildId']
        print(f'http://127.0.0.1:{PORT}/  {server.build_id}', flush=True)
        server.serve_forever()
