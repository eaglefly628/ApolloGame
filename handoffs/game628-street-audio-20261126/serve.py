"""Serve the audio-enabled release of the packaged Game628 double street."""
import argparse
import hashlib
import importlib.util
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
BASE = HERE.with_name('game628-unified-motion-20261126')
AUDIO = HERE.parents[1] / 'public/games/game628/audio'

base_spec = importlib.util.spec_from_file_location('game628_baseline_server', BASE / 'serve.py')
base_server = importlib.util.module_from_spec(base_spec)
base_spec.loader.exec_module(base_server)


class Preview(base_server.Preview):
    def is_ride(self):
        return self.headers.get('Host', '').split(':')[0] == 'localhost'

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/build-info.json':
            baseline = json.loads((BASE / 'build-info.json').read_text())['buildId']
            data = json.dumps({'buildId': self.server.build_id, 'baseline': baseline}).encode()
            mime = 'application/json'
        elif path.rstrip('/') == '/prototype' and self.is_ride():
            data = self.server.ride_entry
            mime = 'text/html; charset=utf-8'
        else:
            super().do_GET()
            return
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def translate_path(self, url):
        path = urlsplit(url).path
        if path.startswith('/games/game628/audio/'):
            file = (AUDIO / path.removeprefix('/games/game628/audio/')).resolve()
            return str(file if file.is_relative_to(AUDIO) else HERE / '.missing')
        if path.startswith('/ride-audio/'):
            file = (HERE / 'ride-web' / path.removeprefix('/ride-audio/')).resolve()
            return str(file if file.is_relative_to(HERE / 'ride-web') else HERE / '.missing')
        if self.is_ride():
            return super().translate_path(url)
        if path in ('', '/'):
            return str(HERE / 'web/index.html')
        if path.rstrip('/') == '/prototype':
            return str(HERE / 'block-web/prototype/index.html')
        original = Path(super().translate_path(url))
        if original.is_relative_to(BASE):
            relative = original.relative_to(BASE)
            if relative.parts[:1] in (('web',), ('block-web',)):
                compiled = HERE / relative
                if compiled.is_file():
                    return str(compiled)
        relative = Path(path.lstrip('/'))
        if '..' not in relative.parts:
            for folder in ('web', 'block-web'):
                compiled = HERE / folder / relative
                if compiled.is_file():
                    return str(compiled)
        return str(original)


def build_id():
    identity = hashlib.sha256((BASE / 'build-info.json').read_bytes())
    for root in (HERE / 'web', HERE / 'block-web', HERE / 'ride-web', AUDIO):
        for file in sorted(root.rglob('*')):
            if file.is_file():
                identity.update(file.relative_to(root).as_posix().encode())
                identity.update(hashlib.sha256(file.read_bytes()).digest())
    return 'G628-audio-' + identity.hexdigest()[:12]


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--port', type=int, default=19064)
    with ThreadingHTTPServer(('127.0.0.1', args.parse_args().port), partial(Preview,directory=str(BASE))) as server:
        server.build_id = build_id()
        ride_page = (BASE / 'site/ride/build/index.html').read_text()
        if ride_page.count('</body>') != 1:
            raise ValueError('Unexpected packaged ride page')
        ride_script = '<script type="module" src="/ride-audio/ride-audio.js"></script>'
        server.ride_entry = ride_page.replace('</body>', ride_script + '</body>').encode()
        print(f'http://127.0.0.1:{server.server_port}/  {server.build_id}',flush=True)
        server.serve_forever()
