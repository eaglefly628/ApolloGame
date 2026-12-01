"""Expose the isolated shell, scene host and pinned static assets on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import os

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get('GAME628_AVATAR_PORT', '18953'))

class Preview(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        route = urlsplit(path).path.rstrip('/')
        if route == '/build-info.json':
            return str(HERE / 'build-info.json')
        if route == '/appearance-preview':
            return str(HERE / 'editor-web/editor.html')
        if route in ('', '/prototype'):
            return str(HERE / ('block-web/prototype/index.html' if route else 'web/index.html'))
        relative = Path(super().translate_path(path)).relative_to(HERE)
        if relative.parts[:2] == ('appearance-preview', 'avatar-ui-assets'):
            return str(HERE / 'editor-web' / Path(*relative.parts[1:]))
        for directory in ('block-web','web','site'):
            file = HERE / directory / relative
            if file.is_file():
                return str(file)
        return str(HERE / 'site' / relative)

    def list_directory(self, _path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Game628-Build', self.server.build_id)
        super().end_headers()

if __name__ == '__main__':
    identity_file = HERE / 'build-info.json'
    identity = json.loads(identity_file.read_text()) if identity_file.is_file() else {}
    with ThreadingHTTPServer(('127.0.0.1',PORT), partial(Preview,directory=str(HERE))) as server:
        server.build_id = identity.get('buildId', 'G628-avatar-local-source')
        print(f'http://127.0.0.1:{PORT}/  {server.build_id}',flush=True)
        server.serve_forever()
